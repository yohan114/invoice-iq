import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import ZAI from 'z-ai-web-dev-sdk';

const PDF_CONVERTER_PORT = '3002';
const PDF_CONVERTER_URL = 'http://localhost:3002';

const INVOICE_PROMPT = `You are extracting data from an INVOICE document. Extract:
- Invoice Number
- Supplier name
- Date
- List of items with: description, price, quantity if available

Return ONLY valid JSON:
{
  "documentType": "invoice",
  "invoiceNumber": "INV-001",
  "supplier": "Supplier Name",
  "date": "2024-01-15",
  "items": [
    {"description": "Item description", "price": 100.00, "quantity": 1}
  ]
}`;

const MRN_PROMPT = `You are extracting data from an MRN (Material Receipt Note) document. Extract:
- MRN numbers for each item
- Item descriptions
- Any reference numbers

Return ONLY valid JSON:
{
  "documentType": "mrn",
  "mrnNumber": "MRN-001",
  "items": [
    {"mrn": "MRN-001", "description": "Item description", "referenceNumber": "REF-001"}
  ]
}`;

const GRN_PROMPT = `You are extracting data from a GRN (Goods Receipt Note) document. This document has ALL items. Extract:
- GRN number
- ALL items with their details: MRN, description, quantity, unit price, total

Return ONLY valid JSON:
{
  "documentType": "grn",
  "grnNumber": "GRN-001",
  "items": [
    {"mrn": "MRN-001", "description": "Item description", "quantity": 5, "unitPrice": 100.00, "total": 500.00}
  ]
}`;

const COMBINED_PROMPT = `You are extracting data from a combination of invoice, MRN, and GRN documents. Extract ALL items and combine information:
- From Invoice: invoice number, supplier, date
- From MRN: MRN numbers
- From GRN: GRN number, complete item list with quantities and prices

Return ONLY valid JSON with ALL items:
{
  "invoiceNumber": "INV-001",
  "supplier": "Supplier Name", 
  "date": "2024-01-15",
  "grnNumber": "GRN-001",
  "items": [
    {
      "mrn": "MRN-001",
      "description": "Item description",
      "price": 100.00,
      "quantity": 5,
      "total": 500.00,
      "purchaseType": "Local"
    }
  ]
}`;

// Helper function to detect MIME type from file
function getMimeType(file: File): string {
  const type = file.type;
  if (type && (type.startsWith('image/') || type === 'application/pdf')) {
    return type;
  }
  
  const ext = file.name.split('.').pop()?.toLowerCase();
  switch (ext) {
    case 'png': return 'image/png';
    case 'gif': return 'image/gif';
    case 'webp': return 'image/webp';
    case 'bmp': return 'image/bmp';
    case 'pdf': return 'application/pdf';
    default: return 'image/jpeg';
  }
}

// Background processing function
async function processScan(scanId: string, files: {
  invoice?: { buffer: Buffer; name: string; type: string };
  mrn?: { buffer: Buffer; name: string; type: string };
  grn?: { buffer: Buffer; name: string; type: string };
  single?: { buffer: Buffer; name: string; type: string };
}, isCombinedUpload: boolean) {
  try {
    console.log(`Starting background processing for scan ${scanId}`);
    
    const zai = await ZAI.create();
    let imagesToProcess: { url: string; type: string }[] = [];
    
    // Helper to convert buffer to base64 image
    const bufferToImage = (buffer: Buffer, mimeType: string): Promise<string> => {
      return new Promise((resolve) => {
        if (mimeType === 'application/pdf') {
          // Convert PDF via mini-service
          fetch(`${PDF_CONVERTER_URL}/?XTransformPort=${PDF_CONVERTER_PORT}`, {
            method: 'POST',
            body: (() => {
              const fd = new FormData();
              fd.append('file', new Blob([buffer], { type: 'application/pdf' }), 'file.pdf');
              return fd;
            })(),
          })
          .then(res => res.json())
          .then(result => resolve(result.images?.[0] || ''))
          .catch(() => resolve(''));
        } else {
          const base64 = buffer.toString('base64');
          resolve(`data:${mimeType};base64,${base64}`);
        }
      });
    };

    // Process files
    if (isCombinedUpload) {
      console.log('Processing combined 3-document upload...');
      
      if (files.invoice) {
        const img = await bufferToImage(files.invoice.buffer, files.invoice.type);
        if (img) imagesToProcess.push({ url: img, type: 'invoice' });
      }
      if (files.mrn) {
        const img = await bufferToImage(files.mrn.buffer, files.mrn.type);
        if (img) imagesToProcess.push({ url: img, type: 'mrn' });
      }
      if (files.grn) {
        const img = await bufferToImage(files.grn.buffer, files.grn.type);
        if (img) imagesToProcess.push({ url: img, type: 'grn' });
      }
    } else if (files.single) {
      if (files.single.type === 'application/pdf') {
        const pdfFormData = new FormData();
        pdfFormData.append('file', new Blob([files.single.buffer], { type: 'application/pdf' }), files.single.name);
        
        const converterResponse = await fetch(`${PDF_CONVERTER_URL}/?XTransformPort=${PDF_CONVERTER_PORT}`, {
          method: 'POST',
          body: pdfFormData,
        });
        
        if (converterResponse.ok) {
          const result = await converterResponse.json();
          imagesToProcess = result.images.map((url: string) => ({ url, type: 'unknown' }));
        }
      } else {
        const base64 = files.single.buffer.toString('base64');
        const dataUrl = `data:${files.single.type};base64,${base64}`;
        imagesToProcess.push({ url: dataUrl, type: 'unknown' });
      }
    }

    if (imagesToProcess.length === 0) {
      await db.invoiceScan.update({
        where: { id: scanId },
        data: {
          extractedData: JSON.stringify({ error: 'No images to process' }),
          status: 'error',
        },
      });
      return;
    }

    // Process images
    let allExtractedItems: Array<Record<string, unknown>> = [];
    let invoiceNumber: string | null = null;
    let supplier: string | null = null;
    let date: string | null = null;
    let grnNumber: string | null = null;

    // For combined upload, process each document type separately
    if (isCombinedUpload) {
      // Process GRN first (has all items)
      const grnImage = imagesToProcess.find(img => img.type === 'grn');
      if (grnImage) {
        console.log('Processing GRN document...');
        const response = await zai.chat.completions.createVision({
          model: 'glm-4.6v',
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: GRN_PROMPT },
              { type: 'image_url', image_url: { url: grnImage.url } }
            ]
          }],
          thinking: { type: 'disabled' },
        });
        
        const content = response.choices?.[0]?.message?.content || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const data = JSON.parse(jsonMatch[0]);
          if (data.items) {
            allExtractedItems = data.items.map((item: Record<string, unknown>) => ({
              mrn: item.mrn || '',
              description: item.description || '',
              price: item.unitPrice || item.total || 0,
              quantity: item.quantity,
              purchaseType: 'Local',
            }));
          }
          if (data.grnNumber) grnNumber = data.grnNumber;
        }
      }

      // Process Invoice for invoice number and supplier
      const invoiceImage = imagesToProcess.find(img => img.type === 'invoice');
      if (invoiceImage) {
        console.log('Processing Invoice document...');
        const response = await zai.chat.completions.createVision({
          model: 'glm-4.6v',
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: INVOICE_PROMPT },
              { type: 'image_url', image_url: { url: invoiceImage.url } }
            ]
          }],
          thinking: { type: 'disabled' },
        });
        
        const content = response.choices?.[0]?.message?.content || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const data = JSON.parse(jsonMatch[0]);
          if (data.invoiceNumber) invoiceNumber = data.invoiceNumber;
          if (data.supplier) supplier = data.supplier;
          if (data.date) date = data.date;
          
          if (data.items && data.items.length > 0) {
            data.items.forEach((invItem: Record<string, unknown>) => {
              const existingItem = allExtractedItems.find(
                (item: Record<string, unknown>) => 
                  item.description && invItem.description && 
                  String(item.description).toLowerCase().includes(String(invItem.description).toLowerCase().substring(0, 20))
              );
              if (existingItem && invItem.price) {
                existingItem.price = invItem.price;
              }
            });
          }
        }
      }

      // Process MRN for MRN numbers
      const mrnImage = imagesToProcess.find(img => img.type === 'mrn');
      if (mrnImage) {
        console.log('Processing MRN document...');
        const response = await zai.chat.completions.createVision({
          model: 'glm-4.6v',
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: MRN_PROMPT },
              { type: 'image_url', image_url: { url: mrnImage.url } }
            ]
          }],
          thinking: { type: 'disabled' },
        });
        
        const content = response.choices?.[0]?.message?.content || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const data = JSON.parse(jsonMatch[0]);
          if (data.items && data.items.length > 0) {
            data.items.forEach((mrnItem: Record<string, unknown>) => {
              const existingItem = allExtractedItems.find(
                (item: Record<string, unknown>) => 
                  item.description && mrnItem.description && 
                  (String(item.description).toLowerCase().includes(String(mrnItem.description).toLowerCase().substring(0, 15)) ||
                   String(mrnItem.description).toLowerCase().includes(String(item.description).toLowerCase().substring(0, 15)))
              );
              if (existingItem && mrnItem.mrn) {
                existingItem.mrn = mrnItem.mrn;
              }
              if (!existingItem && mrnItem.mrn && mrnItem.description) {
                allExtractedItems.push({
                  mrn: mrnItem.mrn,
                  description: mrnItem.description,
                  price: 0,
                  purchaseType: 'Local',
                });
              }
            });
          }
        }
      }
    } else {
      // Single file - use combined prompt
      for (const imageData of imagesToProcess) {
        const response = await zai.chat.completions.createVision({
          model: 'glm-4.6v',
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: COMBINED_PROMPT },
              { type: 'image_url', image_url: { url: imageData.url } }
            ]
          }],
          thinking: { type: 'disabled' },
        });

        const content = response.choices?.[0]?.message?.content || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const data = JSON.parse(jsonMatch[0]);
          if (data.items) {
            allExtractedItems = allExtractedItems.concat(data.items.map((item: Record<string, unknown>) => ({
              mrn: item.mrn || '',
              description: item.description || '',
              price: item.price || item.unitPrice || 0,
              purchaseType: item.purchaseType || 'Local',
            })));
          }
          if (!invoiceNumber && data.invoiceNumber) invoiceNumber = data.invoiceNumber;
          if (!supplier && data.supplier) supplier = data.supplier;
          if (!date && data.date) date = data.date;
          if (!grnNumber && data.grnNumber) grnNumber = data.grnNumber;
        }
      }
    }

    console.log(`Total extracted items: ${allExtractedItems.length}`);

    // Validate items - generate MRN if missing
    const validatedItems = allExtractedItems.map((item, index) => {
      if (!item.mrn || String(item.mrn).trim() === '') {
        return { ...item, mrn: `MRN-${Date.now()}-${index}` };
      }
      return { ...item, mrn: String(item.mrn).trim() };
    });

    // Update scan record with results
    await db.invoiceScan.update({
      where: { id: scanId },
      data: {
        extractedData: JSON.stringify({
          invoiceNumber, supplier, date, grnNumber,
          items: validatedItems,
          pageCount: imagesToProcess.length,
        }),
        status: 'processed',
        itemCount: validatedItems.length,
      },
    });

    console.log(`Scan ${scanId} completed successfully with ${validatedItems.length} items`);
  } catch (error) {
    console.error(`Scan ${scanId} failed:`, error);
    await db.invoiceScan.update({
      where: { id: scanId },
      data: {
        extractedData: JSON.stringify({ error: String(error) }),
        status: 'error',
      },
    });
  }
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    
    const invoiceFile = formData.get('invoice') as File;
    const mrnFile = formData.get('mrn') as File;
    const grnFile = formData.get('grn') as File;
    const singleFile = formData.get('file') as File;
    
    const isCombinedUpload = !!(invoiceFile || mrnFile || grnFile);
    const file = singleFile || invoiceFile || mrnFile || grnFile;

    console.log('Scanning:', file?.name, file?.size, 'bytes, type:', file?.type, 'combined:', isCombinedUpload);

    if (!file) {
      return NextResponse.json({ error: 'No file provided. Please select at least one file to scan.' }, { status: 400 });
    }

    // Create scan record immediately
    const scan = await db.invoiceScan.create({
      data: {
        fileName: isCombinedUpload ? 'Combined (Invoice + MRN + GRN)' : file.name,
        extractedData: '',
        status: 'pending',
        itemCount: 0,
      },
    });

    // Return immediately with scan ID
    const scanId = scan.id;
    
    // Process in true background using setTimeout to ensure response is sent first
    setTimeout(() => {
      (async () => {
        try {
          // Read files into buffers
          const files: {
            invoice?: { buffer: Buffer; name: string; type: string };
            mrn?: { buffer: Buffer; name: string; type: string };
            grn?: { buffer: Buffer; name: string; type: string };
            single?: { buffer: Buffer; name: string; type: string };
          } = {};

          if (invoiceFile) {
            const bytes = await invoiceFile.arrayBuffer();
            files.invoice = {
              buffer: Buffer.from(bytes),
              name: invoiceFile.name,
              type: getMimeType(invoiceFile),
            };
          }
          if (mrnFile) {
            const bytes = await mrnFile.arrayBuffer();
            files.mrn = {
              buffer: Buffer.from(bytes),
              name: mrnFile.name,
              type: getMimeType(mrnFile),
            };
          }
          if (grnFile) {
            const bytes = await grnFile.arrayBuffer();
            files.grn = {
              buffer: Buffer.from(bytes),
              name: grnFile.name,
              type: getMimeType(grnFile),
            };
          }
          if (singleFile) {
            const bytes = await singleFile.arrayBuffer();
            files.single = {
              buffer: Buffer.from(bytes),
              name: singleFile.name,
              type: getMimeType(singleFile),
            };
          }

          await processScan(scanId, files, isCombinedUpload);
        } catch (err) {
          console.error('Background scan error:', err);
          try {
            await db.invoiceScan.update({
              where: { id: scanId },
              data: {
                extractedData: JSON.stringify({ error: String(err) }),
                status: 'error',
              },
            });
          } catch (dbErr) {
            console.error('Failed to update scan error status:', dbErr);
          }
        }
      })();
    }, 100);

    // Return immediately with scan ID for polling
    return NextResponse.json({
      scanId: scan.id,
      status: 'pending',
      message: 'Scan started. Poll for results.',
    });

  } catch (error) {
    console.error('Scan Error:', error);
    return NextResponse.json(
      { error: 'Failed to start scan', details: String(error) },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const scanId = searchParams.get('scanId');

    if (scanId) {
      const scan = await db.invoiceScan.findUnique({
        where: { id: scanId },
      });
      
      if (!scan) {
        return NextResponse.json({ error: 'Scan not found' }, { status: 404 });
      }

      // Parse extracted data
      let extractedData = null;
      if (scan.extractedData) {
        try {
          extractedData = JSON.parse(scan.extractedData);
        } catch {
          extractedData = { raw: scan.extractedData };
        }
      }

      return NextResponse.json({
        scanId: scan.id,
        status: scan.status,
        itemCount: scan.itemCount,
        fileName: scan.fileName,
        createdAt: scan.createdAt,
        ...extractedData,
      });
    }

    // List all scans
    const scans = await db.invoiceScan.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return NextResponse.json(scans);
  } catch (error) {
    console.error('Error fetching scans:', error);
    return NextResponse.json({ error: 'Failed to fetch scans' }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function POST(request: NextRequest) {
  console.log('=== BATCH API CALLED ===');
  
  try {
    const data = await request.json();
    console.log('Request data:', JSON.stringify(data, null, 2));
    
    const { items } = data as { 
      items: Array<{
        mrn: string;
        description: string;
        purchaseType: string;
        vehicleNumber?: string | null;
        currentPrice: number;
        grnNumber?: string | null;
        invoiceNumber?: string | null;
        supplier?: string | null;
      }>
    };

    console.log(`Batch import: Processing ${items?.length || 0} items`);

    if (!items || !Array.isArray(items) || items.length === 0) {
      console.log('ERROR: No items provided');
      return NextResponse.json({ error: 'No items provided' }, { status: 400 });
    }

    const results = {
      created: 0,
      updated: 0,
      errors: [] as string[],
    };

    // Process each item
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      console.log(`Processing item ${i + 1}/${items.length}: MRN=${item.mrn}`);
      
      try {
        // Validate required fields
        if (!item.mrn || item.mrn.trim() === '') {
          const error = `Missing MRN for item ${i + 1}: ${item.description || 'Unknown'}`;
          results.errors.push(error);
          console.log(error);
          continue;
        }

        if (!item.description || item.description.trim() === '') {
          item.description = 'Unknown Item';
        }

        // Check if item exists
        const existingItem = await db.inventoryItem.findUnique({
          where: { mrn: item.mrn.trim() },
        });

        console.log(`Item ${item.mrn} exists: ${!!existingItem}`);

        if (existingItem) {
          // Update existing item and create price history
          await db.$transaction(async (tx) => {
            // Create price history entry for old price if price changed
            if (existingItem.currentPrice !== item.currentPrice) {
              await tx.priceHistory.create({
                data: {
                  itemId: existingItem.id,
                  price: existingItem.currentPrice,
                  invoiceNumber: existingItem.invoiceNumber,
                  date: existingItem.updatedAt,
                },
              });
            }

            // Update the item
            await tx.inventoryItem.update({
              where: { id: existingItem.id },
              data: {
                description: item.description,
                purchaseType: item.purchaseType || 'Local',
                vehicleNumber: item.vehicleNumber || null,
                currentPrice: item.currentPrice || 0,
                grnNumber: item.grnNumber || null,
                invoiceNumber: item.invoiceNumber || null,
                supplier: item.supplier || null,
                date: new Date(),
              },
            });
          });

          results.updated++;
          console.log(`Updated item: ${item.mrn} - ${item.description}`);
        } else {
          // Create new item
          const newItem = await db.inventoryItem.create({
            data: {
              mrn: item.mrn.trim(),
              description: item.description,
              purchaseType: item.purchaseType || 'Local',
              vehicleNumber: item.vehicleNumber || null,
              currentPrice: item.currentPrice || 0,
              grnNumber: item.grnNumber || null,
              invoiceNumber: item.invoiceNumber || null,
              supplier: item.supplier || null,
            },
          });

          results.created++;
          console.log(`Created item: ${item.mrn} - ${item.description}, ID: ${newItem.id}`);
        }
      } catch (itemError) {
        const errorMsg = `${item.mrn}: ${String(itemError)}`;
        results.errors.push(errorMsg);
        console.error(`Error saving item ${item.mrn}:`, itemError);
      }
    }

    console.log(`Batch import complete: ${results.created} created, ${results.updated} updated, ${results.errors.length} errors`);

    const response = {
      success: true,
      results,
      message: `${results.created} new items added, ${results.updated} items updated${results.errors.length > 0 ? `, ${results.errors.length} errors` : ''}`,
    };
    
    console.log('Sending response:', JSON.stringify(response));
    return NextResponse.json(response);
  } catch (error) {
    console.error('Batch import error:', error);
    return NextResponse.json(
      { error: 'Failed to import items', details: String(error) },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { items } = data as { items: Array<{
      mrn: string;
      description: string;
      purchaseType: string;
      vehicleNumber?: string;
      currentPrice: number;
      grnNumber?: string;
      invoiceNumber?: string;
      supplier?: string;
    }> };

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: 'No items provided' }, { status: 400 });
    }

    const results = {
      created: 0,
      updated: 0,
      errors: [] as string[],
    };

    for (const item of items) {
      try {
        if (!item.mrn || !item.description || item.currentPrice === undefined) {
          results.errors.push(`Missing required fields for item: ${JSON.stringify(item)}`);
          continue;
        }

        const existingItem = await db.inventoryItem.findUnique({
          where: { mrn: item.mrn },
        });

        if (existingItem) {
          // Update and save price history
          await db.$transaction(async (tx) => {
            await tx.priceHistory.create({
              data: {
                itemId: existingItem.id,
                price: existingItem.currentPrice,
                invoiceNumber: existingItem.invoiceNumber,
                date: existingItem.updatedAt,
              },
            });

            await tx.inventoryItem.update({
              where: { id: existingItem.id },
              data: {
                description: item.description,
                purchaseType: item.purchaseType || existingItem.purchaseType,
                vehicleNumber: item.vehicleNumber || existingItem.vehicleNumber,
                currentPrice: item.currentPrice,
                grnNumber: item.grnNumber || existingItem.grnNumber,
                invoiceNumber: item.invoiceNumber || existingItem.invoiceNumber,
                supplier: item.supplier || existingItem.supplier,
                date: new Date(),
              },
            });
          });
          results.updated++;
        } else {
          // Create new item
          await db.inventoryItem.create({
            data: {
              mrn: item.mrn,
              description: item.description,
              purchaseType: item.purchaseType || 'Local',
              vehicleNumber: item.vehicleNumber,
              currentPrice: item.currentPrice,
              grnNumber: item.grnNumber,
              invoiceNumber: item.invoiceNumber,
              supplier: item.supplier,
            },
          });
          results.created++;
        }
      } catch (error) {
        results.errors.push(`Error processing item ${item.mrn}: ${error}`);
      }
    }

    return NextResponse.json({
      message: 'Import completed',
      results,
    });
  } catch (error) {
    console.error('Error importing items:', error);
    return NextResponse.json(
      { error: 'Failed to import items' },
      { status: 500 }
    );
  }
}

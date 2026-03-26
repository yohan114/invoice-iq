import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { scanId, items } = data as { 
      scanId: string; 
      items: Array<{
        id: string;
        confirmed: boolean;
        edits?: Record<string, unknown>;
      }> 
    };

    if (!scanId || !items || !Array.isArray(items)) {
      return NextResponse.json({ error: 'Invalid request data' }, { status: 400 });
    }

    const results = {
      created: 0,
      updated: 0,
      skipped: 0,
      errors: [] as string[],
    };

    for (const item of items) {
      try {
        const scanItem = await db.invoiceScanItem.findUnique({
          where: { id: item.id },
        });

        if (!scanItem) {
          results.errors.push(`Scan item ${item.id} not found`);
          continue;
        }

        if (!item.confirmed) {
          // Mark as skipped
          await db.invoiceScanItem.update({
            where: { id: item.id },
            data: { status: 'skipped' },
          });
          results.skipped++;
          continue;
        }

        // Use edited values or original values
        const mrn = String((item.edits?.mrn as string) || scanItem.mrn);
        const description = String((item.edits?.description as string) || scanItem.description);
        const price = Number((item.edits?.price as number) || scanItem.price);
        const purchaseType = String((item.edits?.purchaseType as string) || scanItem.purchaseType);
        const vehicleNumber = (item.edits?.vehicleNumber as string) || scanItem.vehicleNumber;
        const grnNumber = (item.edits?.grnNumber as string) || scanItem.grnNumber;
        const invoiceNumber = (item.edits?.invoiceNumber as string) || scanItem.invoiceNumber;
        const supplier = (item.edits?.supplier as string) || scanItem.supplier;

        // Check if item exists
        const existingItem = await db.inventoryItem.findUnique({
          where: { mrn },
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
                description,
                purchaseType,
                vehicleNumber,
                currentPrice: price,
                grnNumber,
                invoiceNumber,
                supplier,
                date: new Date(),
              },
            });
          });

          // Update scan item
          await db.invoiceScanItem.update({
            where: { id: item.id },
            data: {
              status: 'confirmed',
              matchedItemId: existingItem.id,
            },
          });

          results.updated++;
        } else {
          // Create new item
          const newItem = await db.inventoryItem.create({
            data: {
              mrn,
              description,
              purchaseType,
              vehicleNumber,
              currentPrice: price,
              grnNumber,
              invoiceNumber,
              supplier,
            },
          });

          // Update scan item
          await db.invoiceScanItem.update({
            where: { id: item.id },
            data: {
              status: 'confirmed',
              matchedItemId: newItem.id,
            },
          });

          results.created++;
        }
      } catch (error) {
        results.errors.push(`Error processing item ${item.id}: ${error}`);
      }
    }

    // Update scan status if all items processed
    const pendingItems = await db.invoiceScanItem.count({
      where: { scanId, status: 'pending' },
    });

    if (pendingItems === 0) {
      await db.invoiceScan.update({
        where: { id: scanId },
        data: { status: 'processed' },
      });
    }

    return NextResponse.json({
      message: 'Items processed successfully',
      results,
    });
  } catch (error) {
    console.error('Error confirming scan items:', error);
    return NextResponse.json(
      { error: 'Failed to confirm scan items' },
      { status: 500 }
    );
  }
}

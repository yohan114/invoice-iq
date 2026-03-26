import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const item = await db.inventoryItem.findUnique({
      where: { id },
      include: {
        priceHistory: {
          orderBy: { date: 'desc' },
        },
      },
    });

    if (!item) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    return NextResponse.json(item);
  } catch (error) {
    console.error('Error fetching item:', error);
    return NextResponse.json(
      { error: 'Failed to fetch item' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const data = await request.json();
    const { mrn, description, purchaseType, vehicleNumber, currentPrice, grnNumber, invoiceNumber, supplier } = data;

    const existingItem = await db.inventoryItem.findUnique({
      where: { id },
    });

    if (!existingItem) {
      return NextResponse.json({ error: 'Item not found' }, { status: 404 });
    }

    // If price changed, save to history
    if (currentPrice !== existingItem.currentPrice) {
      const updatedItem = await db.$transaction(async (tx) => {
        // Create price history entry for old price
        await tx.priceHistory.create({
          data: {
            itemId: existingItem.id,
            price: existingItem.currentPrice,
            invoiceNumber: existingItem.invoiceNumber,
            date: existingItem.updatedAt,
          },
        });

        // Update the item
        return tx.inventoryItem.update({
          where: { id },
          data: {
            mrn,
            description,
            purchaseType,
            vehicleNumber,
            currentPrice,
            grnNumber,
            invoiceNumber,
            supplier,
            date: new Date(),
          },
        });
      });

      return NextResponse.json({
        item: updatedItem,
        priceChanged: true,
        message: 'Item updated with price history preserved',
      });
    }

    // Price didn't change, just update
    const updatedItem = await db.inventoryItem.update({
      where: { id },
      data: {
        mrn,
        description,
        purchaseType,
        vehicleNumber,
        currentPrice,
        grnNumber,
        invoiceNumber,
        supplier,
        date: new Date(),
      },
    });

    return NextResponse.json({
      item: updatedItem,
      priceChanged: false,
      message: 'Item updated',
    });
  } catch (error) {
    console.error('Error updating item:', error);
    return NextResponse.json(
      { error: 'Failed to update item' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    
    await db.inventoryItem.delete({
      where: { id },
    });

    return NextResponse.json({ message: 'Item deleted successfully' });
  } catch (error) {
    console.error('Error deleting item:', error);
    return NextResponse.json(
      { error: 'Failed to delete item' },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { Prisma } from '@prisma/client';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const purchaseType = searchParams.get('purchaseType') || '';
    const sortBy = searchParams.get('sortBy') || 'createdAt';
    const sortOrder = searchParams.get('sortOrder') || 'desc';
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');
    const skip = (page - 1) * limit;

    const where: Prisma.InventoryItemWhereInput = {};

    if (search) {
      where.OR = [
        { mrn: { contains: search } },
        { description: { contains: search } },
        { vehicleNumber: { contains: search } },
        { invoiceNumber: { contains: search } },
        { supplier: { contains: search } },
      ];
    }

    if (purchaseType) {
      where.purchaseType = purchaseType;
    }

    const [items, total] = await Promise.all([
      db.inventoryItem.findMany({
        where,
        include: {
          priceHistory: {
            orderBy: { date: 'desc' },
            take: 5,
          },
        },
        orderBy: {
          [sortBy]: sortOrder as 'asc' | 'desc',
        },
        skip,
        take: limit,
      }),
      db.inventoryItem.count({ where }),
    ]);

    return NextResponse.json({
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    console.error('Error fetching inventory:', error);
    return NextResponse.json(
      { error: 'Failed to fetch inventory' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const data = await request.json();
    const { mrn, description, purchaseType, vehicleNumber, currentPrice, grnNumber, invoiceNumber, supplier } = data;

    // Check if item with MRN already exists
    const existingItem = await db.inventoryItem.findUnique({
      where: { mrn },
    });

    if (existingItem) {
      // Update existing item and add price history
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

        // Update the item with new price
        return tx.inventoryItem.update({
          where: { id: existingItem.id },
          data: {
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
        isUpdate: true,
        message: 'Item updated and price history preserved',
      });
    }

    // Create new item
    const newItem = await db.inventoryItem.create({
      data: {
        mrn,
        description,
        purchaseType,
        vehicleNumber,
        currentPrice,
        grnNumber,
        invoiceNumber,
        supplier,
      },
    });

    return NextResponse.json({
      item: newItem,
      isUpdate: false,
      message: 'New item created',
    });
  } catch (error) {
    console.error('Error creating inventory item:', error);
    return NextResponse.json(
      { error: 'Failed to create inventory item' },
      { status: 500 }
    );
  }
}

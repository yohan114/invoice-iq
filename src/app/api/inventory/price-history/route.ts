import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const itemId = searchParams.get('itemId');
    const days = parseInt(searchParams.get('days') || '30');

    if (itemId) {
      const history = await db.priceHistory.findMany({
        where: { itemId },
        orderBy: { date: 'desc' },
      });
      return NextResponse.json(history);
    }

    // Get all price changes in the last N days
    const since = new Date();
    since.setDate(since.getDate() - days);

    const priceChanges = await db.priceHistory.findMany({
      where: {
        date: { gte: since },
      },
      include: {
        item: {
          select: {
            mrn: true,
            description: true,
            currentPrice: true,
          },
        },
      },
      orderBy: { date: 'desc' },
    });

    // Format for price change report
    const report = priceChanges.map(change => ({
      mrn: change.item.mrn,
      description: change.item.description,
      oldPrice: change.price,
      newPrice: change.item.currentPrice,
      invoiceNumber: change.invoiceNumber,
      date: change.date,
    }));

    return NextResponse.json(report);
  } catch (error) {
    console.error('Error fetching price history:', error);
    return NextResponse.json(
      { error: 'Failed to fetch price history' },
      { status: 500 }
    );
  }
}

import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const format = searchParams.get('format') || 'json';
    const search = searchParams.get('search') || '';
    const purchaseType = searchParams.get('purchaseType') || '';

    const where: Record<string, unknown> = {};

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

    const items = await db.inventoryItem.findMany({
      where,
      include: {
        priceHistory: {
          orderBy: { date: 'desc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (format === 'csv') {
      // Generate CSV
      const headers = ['MRN', 'Description', 'Purchase Type', 'Vehicle Number', 'Current Price', 'GRN Number', 'Invoice Number', 'Supplier', 'Date', 'Price History'];
      const rows = items.map(item => [
        item.mrn,
        `"${item.description.replace(/"/g, '""')}"`,
        item.purchaseType,
        item.vehicleNumber || '',
        item.currentPrice,
        item.grnNumber || '',
        item.invoiceNumber || '',
        item.supplier || '',
        item.date.toISOString().split('T')[0],
        `"${item.priceHistory.map(h => `${h.date.toISOString().split('T')[0]}: ${h.price}`).join('; ')}"`,
      ]);

      const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
      
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': 'attachment; filename="inventory-export.csv"',
        },
      });
    }

    // Return JSON format (for Excel-compatible structure)
    const exportData = items.map(item => ({
      MRN: item.mrn,
      Description: item.description,
      'Purchase Type': item.purchaseType,
      'Vehicle Number': item.vehicleNumber || '',
      'Current Price': item.currentPrice,
      'GRN Number': item.grnNumber || '',
      'Invoice Number': item.invoiceNumber || '',
      Supplier: item.supplier || '',
      Date: item.date.toISOString().split('T')[0],
      'Price History': item.priceHistory.map(h => `${h.date.toISOString().split('T')[0]}: ${h.price}`).join('; '),
    }));

    return NextResponse.json(exportData);
  } catch (error) {
    console.error('Error exporting inventory:', error);
    return NextResponse.json(
      { error: 'Failed to export inventory' },
      { status: 500 }
    );
  }
}

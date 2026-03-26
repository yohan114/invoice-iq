# InvoiceIQ - AI-Powered Inventory Management System

A modern inventory management system with AI-powered document scanning capabilities for invoices, MRN (Material Receipt Note), and GRN (Goods Receipt Note).

## Features

- **AI Document Scanning**: Upload invoices, MRN, and GRN documents to automatically extract item data
- **3-Document Workflow**: Combined scanning of Invoice + MRN + GRN for complete data extraction
- **Inventory Management**: Add, edit, delete, and search inventory items
- **Price History Tracking**: Automatic price history logging when prices change
- **Import/Export**: CSV import and export functionality
- **Responsive Design**: Works on desktop and mobile devices

## Tech Stack

- **Frontend**: Next.js 16, React, TypeScript, Tailwind CSS, shadcn/ui
- **Backend**: Next.js API Routes, Prisma ORM
- **Database**: SQLite
- **AI**: VLM (Vision Language Model) for document scanning

## Getting Started

### Prerequisites

- Node.js 18+
- Bun (recommended) or npm

### Installation

1. Clone the repository:
```bash
git clone https://github.com/YOUR_USERNAME/invoice-iq.git
cd invoice-iq
```

2. Install dependencies:
```bash
bun install
```

3. Set up environment variables:
```bash
cp .env.example .env
```

4. Initialize the database:
```bash
bunx prisma db push
```

5. Start the development server:
```bash
bun run dev
```

6. Open [http://localhost:3000](http://localhost:3000) in your browser.

## Environment Variables

Create a `.env` file with the following variables:

```env
DATABASE_URL="file:./db/custom.db"
```

## Usage

### AI Scanner

1. Click "AI Scan" button
2. Choose between:
   - **3-Document Scan**: Upload Invoice + MRN + GRN together
   - **Single/Bulk Scan**: Upload individual documents
3. Review extracted items
4. Edit if needed
5. Click "Confirm & Add Items"

### Manual Entry

1. Click "Add Item" button
2. Fill in the item details
3. Click "Add" to save

### Import/Export

- **Export**: Click "Export" to download inventory as CSV
- **Import**: Click "Import" to upload a CSV file

## Unique Item Identification

Items are uniquely identified by the combination of:
- Description
- Quantity (QTY)
- Vehicle Number

If an item with the same combination exists, it will be updated and price history will be logged.

## License

MIT License

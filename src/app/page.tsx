'use client';

import { useState, useEffect, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Separator } from '@/components/ui/separator';
import { toast } from 'sonner';
import {
  Plus,
  Search,
  Upload,
  Download,
  FileText,
  MoreHorizontal,
  Pencil,
  Trash2,
  History,
  ScanLine,
  Loader2,
  Package,
  TrendingUp,
  Settings,
  X,
  Check,
  Printer,
  FileSpreadsheet,
} from 'lucide-react';

interface InventoryItem {
  id: string;
  mrn: string;
  description: string;
  purchaseType: string;
  vehicleNumber: string | null;
  currentPrice: number;
  grnNumber: string | null;
  invoiceNumber: string | null;
  supplier: string | null;
  date: string;
  createdAt: string;
  updatedAt: string;
  priceHistory: PriceHistory[];
}

interface PriceHistory {
  id: string;
  price: number;
  invoiceNumber: string | null;
  date: string;
}

interface ApiResponse {
  items: InventoryItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export default function InvoiceIQ() {
  // State
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [purchaseType, setPurchaseType] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  // Dialogs
  const [showAddEdit, setShowAddEdit] = useState(false);
  const [showScanner, setShowScanner] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showReports, setShowReports] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Current item for editing
  const [currentItem, setCurrentItem] = useState<InventoryItem | null>(null);
  const [itemToDelete, setItemToDelete] = useState<InventoryItem | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    mrn: '',
    description: '',
    purchaseType: 'Local',
    vehicleNumber: '',
    currentPrice: '',
    grnNumber: '',
    invoiceNumber: '',
    supplier: '',
  });

  // Scanner state
  const [scanMode, setScanMode] = useState<'single' | 'combined'>('combined');
  const [invoiceFile, setInvoiceFile] = useState<File | null>(null);
  const [mrnFile, setMrnFile] = useState<File | null>(null);
  const [grnFile, setGrnFile] = useState<File | null>(null);
  const [scanFiles, setScanFiles] = useState<File[]>([]);
  const [scanResult, setScanResult] = useState<{
    invoiceNumber?: string;
    supplier?: string;
    date?: string;
    grnNumber?: string;
    pageCount?: number;
    documentTypes?: string[];
    items: Array<{
      id?: string;
      mrn: string;
      description: string;
      price: number;
      purchaseType: string;
      vehicleNumber?: string;
      grnNumber?: string;
      invoiceNumber?: string;
      supplier?: string;
      confirmed?: boolean;
    }>;
  } | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState({ current: 0, total: 0 });

  // Price history
  const [historyItem, setHistoryItem] = useState<InventoryItem | null>(null);
  const [priceChanges, setPriceChanges] = useState<Array<{
    mrn: string;
    description: string;
    oldPrice: number;
    newPrice: number;
    invoiceNumber: string | null;
    date: string;
  }>>([]);

  // Import state
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importPreview, setImportPreview] = useState<Array<Record<string, unknown>>>([]);

  // Settings
  const [claudeApiKey, setClaudeApiKey] = useState('');

  // Fetch inventory items
  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: page.toString(),
        limit: '20',
        search,
        purchaseType,
        sortBy,
        sortOrder,
      });
      
      const res = await fetch(`/api/inventory?${params}`);
      const data: ApiResponse = await res.json();
      
      setItems(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
    } catch {
      toast.error('Failed to fetch inventory');
    } finally {
      setLoading(false);
    }
  }, [page, search, purchaseType, sortBy, sortOrder]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // Fetch settings
  useEffect(() => {
    fetch('/api/settings?key=claudeApiKey')
      .then(res => res.json())
      .then(data => setClaudeApiKey(data.value || ''))
      .catch(() => {});
  }, []);

  // Form handlers
  const resetForm = () => {
    setFormData({
      mrn: '',
      description: '',
      purchaseType: 'Local',
      vehicleNumber: '',
      currentPrice: '',
      grnNumber: '',
      invoiceNumber: '',
      supplier: '',
    });
    setCurrentItem(null);
  };

  const openAddDialog = () => {
    resetForm();
    setShowAddEdit(true);
  };

  const openEditDialog = (item: InventoryItem) => {
    setCurrentItem(item);
    setFormData({
      mrn: item.mrn,
      description: item.description,
      purchaseType: item.purchaseType,
      vehicleNumber: item.vehicleNumber || '',
      currentPrice: item.currentPrice.toString(),
      grnNumber: item.grnNumber || '',
      invoiceNumber: item.invoiceNumber || '',
      supplier: item.supplier || '',
    });
    setShowAddEdit(true);
  };

  const handleSubmit = async () => {
    try {
      const payload = {
        ...formData,
        currentPrice: parseFloat(formData.currentPrice) || 0,
      };

      let res;
      if (currentItem) {
        res = await fetch(`/api/inventory/${currentItem.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      } else {
        res = await fetch('/api/inventory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      }

      const data = await res.json();
      
      if (data.error) {
        toast.error(data.error);
        return;
      }

      toast.success(data.message);
      setShowAddEdit(false);
      resetForm();
      fetchItems();
    } catch {
      toast.error('Failed to save item');
    }
  };

  const handleDelete = async () => {
    if (!itemToDelete) return;

    try {
      const res = await fetch(`/api/inventory/${itemToDelete.id}`, {
        method: 'DELETE',
      });

      if (res.ok) {
        toast.success('Item deleted');
        setShowDeleteConfirm(false);
        setItemToDelete(null);
        fetchItems();
      } else {
        toast.error('Failed to delete item');
      }
    } catch {
      toast.error('Failed to delete item');
    }
  };

  // Scanner handlers
  const handleScanUpload = async () => {
    // Check if we have files to scan
    const hasFiles = scanMode === 'combined' 
      ? (invoiceFile || mrnFile || grnFile)
      : scanFiles.length > 0;
    
    if (!hasFiles) {
      toast.error('Please select files to scan');
      return;
    }

    // For combined mode, recommend GRN
    if (scanMode === 'combined' && !grnFile) {
      toast.warning('GRN file recommended for complete item extraction');
    }

    setScanning(true);
    setScanResult(null);
    setScanProgress({ current: 0, total: 1 });

    try {
      const formDataObj = new FormData();

      if (scanMode === 'combined') {
        // Combined 3-document upload
        if (invoiceFile) formDataObj.append('invoice', invoiceFile);
        if (mrnFile) formDataObj.append('mrn', mrnFile);
        if (grnFile) formDataObj.append('grn', grnFile);
      } else {
        // Single/bulk file upload
        scanFiles.forEach((file) => {
          formDataObj.append('file', file);
        });
      }

      // Start the scan - this returns immediately
      const res = await fetch('/api/inventory/scan', {
        method: 'POST',
        body: formDataObj,
      });

      // Handle non-OK responses (including 504 gateway timeout)
      if (!res.ok) {
        const text = await res.text();
        let errorMsg = 'Failed to start scan';
        
        if (res.status === 504 || text.includes('504') || text.includes('Gateway')) {
          errorMsg = 'Gateway timeout. The server is processing your request. Please wait and check back in a minute.';
        } else {
          try {
            const jsonErr = JSON.parse(text);
            errorMsg = jsonErr.error || jsonErr.message || errorMsg;
          } catch {
            errorMsg = `Server error (${res.status})`;
          }
        }
        
        toast.error(errorMsg);
        setScanning(false);
        setScanProgress({ current: 0, total: 0 });
        return;
      }

      const data = await res.json();

      if (data.error) {
        toast.error(data.error);
        setScanning(false);
        setScanProgress({ current: 0, total: 0 });
        return;
      }

      // Now poll for results
      const scanId = data.scanId;
      toast.info('Scan started. Processing documents (this takes 40-60 seconds)...');

      // Poll every 3 seconds for up to 2 minutes
      const maxAttempts = 40;
      let attempts = 0;
      
      while (attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 3000));
        attempts++;

        const pollRes = await fetch(`/api/inventory/scan?scanId=${scanId}`);
        const pollData = await pollRes.json();

        if (pollData.status === 'processed') {
          // Scan complete!
          if (!pollData.items || pollData.items.length === 0) {
            toast.warning('No items could be extracted from the documents.');
            setScanning(false);
            setScanProgress({ current: 0, total: 0 });
            return;
          }

          setScanResult({
            invoiceNumber: pollData.invoiceNumber,
            supplier: pollData.supplier,
            date: pollData.date,
            grnNumber: pollData.grnNumber,
            pageCount: pollData.pageCount,
            documentTypes: pollData.documentTypes,
            items: (pollData.items || []).map((item: Record<string, unknown>, index: number) => ({
              id: `temp-${index}`,
              mrn: String(item.mrn || ''),
              description: String(item.description || ''),
              price: Number(item.price) || 0,
              purchaseType: String(item.purchaseType || 'Local'),
              vehicleNumber: item.vehicleNumber ? String(item.vehicleNumber) : undefined,
              grnNumber: item.grnNumber ? String(item.grnNumber) : pollData.grnNumber,
              invoiceNumber: item.invoiceNumber ? String(item.invoiceNumber) : pollData.invoiceNumber,
              supplier: item.supplier ? String(item.supplier) : pollData.supplier,
              confirmed: true,
            })),
          });

          const modeText = scanMode === 'combined' 
            ? 'from documents' 
            : (scanFiles.length > 1 ? ` from ${scanFiles.length} files` : '');
          toast.success(`Extracted ${pollData.items?.length || 0} items${modeText}`);
          setScanning(false);
          setScanProgress({ current: 0, total: 0 });
          return;
        }

        if (pollData.status === 'error') {
          toast.error(pollData.error || 'Scan failed');
          setScanning(false);
          setScanProgress({ current: 0, total: 0 });
          return;
        }

        // Update progress indicator
        setScanProgress({ current: attempts, total: maxAttempts });
      }

      // Timeout after 2 minutes
      toast.error('Scan timed out. Please try again.');
      setScanning(false);
      setScanProgress({ current: 0, total: 0 });

    } catch (error) {
      console.error('Scan error:', error);
      
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          toast.error('Scan timed out. Please try again with smaller files.');
        } else {
          toast.error(`Scan failed: ${error.message}`);
        }
      } else {
        toast.error('Failed to scan. Please check your connection and try again.');
      }
    } finally {
      setScanning(false);
      setScanProgress({ current: 0, total: 0 });
    }
  };

  const handleConfirmScan = async () => {
    if (!scanResult || scanResult.items.length === 0) {
      toast.error('No scan result to save');
      return;
    }

    const confirmedItems = scanResult.items.filter(item => item.confirmed);
    
    if (confirmedItems.length === 0) {
      toast.error('No items selected to save');
      return;
    }

    // Show loading toast
    const loadingToast = toast.loading(`Saving ${confirmedItems.length} items...`);
    console.log('Starting batch save for', confirmedItems.length, 'items');

    // Prepare items for batch import
    const itemsToSave = confirmedItems.map(item => ({
      mrn: item.mrn?.trim() || `MRN-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      description: item.description || 'Unknown Item',
      purchaseType: item.purchaseType || 'Local',
      vehicleNumber: item.vehicleNumber || null,
      currentPrice: item.price || 0,
      grnNumber: item.grnNumber || scanResult.grnNumber || null,
      invoiceNumber: item.invoiceNumber || scanResult.invoiceNumber || null,
      supplier: item.supplier || scanResult.supplier || null,
    }));

    console.log('Items to save:', itemsToSave);

    try {
      // Try batch API first
      const res = await fetch('/api/inventory/batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: itemsToSave }),
      });

      console.log('Batch API response status:', res.status);
      const data = await res.json();
      console.log('Batch API response data:', data);

      toast.dismiss(loadingToast);

      if (res.ok && data.success) {
        const { results, message } = data;
        
        if (results.errors && results.errors.length > 0) {
          toast.warning(`${message}. ${results.errors.length} items had errors.`);
          console.error('Save errors:', results.errors);
        } else {
          toast.success(message);
        }

        setShowScanner(false);
        setScanFiles([]);
        setInvoiceFile(null);
        setMrnFile(null);
        setGrnFile(null);
        setScanResult(null);
        fetchItems();
        return;
      }
      
      // If batch API failed, try individual saves
      console.log('Batch API failed, falling back to individual saves');
      toast.loading(`Batch save failed. Saving items individually...`);

      let savedCount = 0;
      let errorCount = 0;

      for (const item of itemsToSave) {
        try {
          const itemRes = await fetch('/api/inventory', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item),
          });
          
          if (itemRes.ok) {
            savedCount++;
          } else {
            errorCount++;
          }
        } catch {
          errorCount++;
        }
      }

      toast.dismiss(loadingToast);
      
      if (savedCount > 0) {
        toast.success(`Saved ${savedCount} items${errorCount > 0 ? `, ${errorCount} failed` : ''}`);
        setShowScanner(false);
        setScanFiles([]);
        setInvoiceFile(null);
        setMrnFile(null);
        setGrnFile(null);
        setScanResult(null);
        fetchItems();
      } else {
        toast.error('Failed to save any items');
      }
    } catch (error) {
      toast.dismiss(loadingToast);
      console.error('Failed to save items:', error);
      toast.error('Failed to save items. Please try again.');
    }
  };

  // History handlers
  const openHistoryDialog = (item: InventoryItem) => {
    setHistoryItem(item);
    setShowHistory(true);
  };

  // Reports handler
  const openReportsDialog = async () => {
    try {
      const res = await fetch('/api/inventory/price-history?days=30');
      const data = await res.json();
      setPriceChanges(data);
      setShowReports(true);
    } catch {
      toast.error('Failed to fetch price changes');
    }
  };

  // Import handlers
  const handleImportFile = async (file: File) => {
    setImportFile(file);
    setImportPreview([]);

    try {
      const text = await file.text();
      const lines = text.split('\n').filter(line => line.trim());
      
      if (lines.length < 2) {
        toast.error('File must have at least a header and one data row');
        return;
      }

      const headers = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/"/g, ''));
      const preview = [];

      for (let i = 1; i < Math.min(lines.length, 6); i++) {
        const values = lines[i].split(',').map(v => v.trim().replace(/"/g, ''));
        const row: Record<string, unknown> = {};
        headers.forEach((header, index) => {
          row[header] = values[index] || '';
        });
        preview.push(row);
      }

      setImportPreview(preview);
    } catch {
      toast.error('Failed to parse file');
    }
  };

  const handleImport = async () => {
    if (!importFile) return;

    setImporting(true);

    try {
      const text = await importFile.text();
      const lines = text.split('\n').filter(line => line.trim());
      const headers = lines[0].split(',').map(h => h.trim().toLowerCase().replace(/"/g, ''));
      const items = [];

      for (let i = 1; i < lines.length; i++) {
        const values = lines[i].split(',').map(v => v.trim().replace(/"/g, ''));
        const row: Record<string, string> = {};
        headers.forEach((header, index) => {
          row[header] = values[index] || '';
        });

        items.push({
          mrn: row.mrn || row['mrn number'] || '',
          description: row.description || row['item description'] || '',
          purchaseType: row.purchasetype || row['purchase type'] || 'Local',
          vehicleNumber: row.vehiclenumber || row['vehicle number'] || null,
          currentPrice: parseFloat(row.currentprice || row.price || row['current price']) || 0,
          grnNumber: row.grnnumber || row['grn number'] || null,
          invoiceNumber: row.invoicenumber || row['invoice number'] || null,
          supplier: row.supplier || null,
        });
      }

      const res = await fetch('/api/inventory/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items }),
      });

      const data = await res.json();
      toast.success(`Import complete: ${data.results.created} created, ${data.results.updated} updated`);
      
      if (data.results.errors.length > 0) {
        console.error('Import errors:', data.results.errors);
      }

      setShowImport(false);
      setImportFile(null);
      setImportPreview([]);
      fetchItems();
    } catch {
      toast.error('Failed to import items');
    } finally {
      setImporting(false);
    }
  };

  // Export handler
  const handleExport = async () => {
    try {
      const res = await fetch('/api/inventory/export?format=csv');
      const text = await res.text();
      
      const blob = new Blob([text], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `inventory-export-${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      URL.revokeObjectURL(url);

      toast.success('Export complete');
    } catch {
      toast.error('Failed to export');
    }
  };

  // Print handler
  const handlePrint = (item: InventoryItem) => {
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
          <title>Item: ${item.mrn}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            h1 { color: #333; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; }
            th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
            th { background: #f5f5f5; }
          </style>
        </head>
        <body>
          <h1>Inventory Item Details</h1>
          <table>
            <tr><th>MRN</th><td>${item.mrn}</td></tr>
            <tr><th>Description</th><td>${item.description}</td></tr>
            <tr><th>Purchase Type</th><td>${item.purchaseType}</td></tr>
            <tr><th>Vehicle Number</th><td>${item.vehicleNumber || '-'}</td></tr>
            <tr><th>Current Price</th><td>${item.currentPrice.toFixed(2)}</td></tr>
            <tr><th>GRN Number</th><td>${item.grnNumber || '-'}</td></tr>
            <tr><th>Invoice Number</th><td>${item.invoiceNumber || '-'}</td></tr>
            <tr><th>Supplier</th><td>${item.supplier || '-'}</td></tr>
            <tr><th>Date</th><td>${new Date(item.date).toLocaleDateString()}</td></tr>
          </table>
          ${item.priceHistory.length > 0 ? `
            <h2>Price History</h2>
            <table>
              <tr><th>Date</th><th>Price</th><th>Invoice</th></tr>
              ${item.priceHistory.map(h => `
                <tr>
                  <td>${new Date(h.date).toLocaleDateString()}</td>
                  <td>${h.price.toFixed(2)}</td>
                  <td>${h.invoiceNumber || '-'}</td>
                </tr>
              `).join('')}
            </table>
          ` : ''}
        </body>
        </html>
      `);
      printWindow.document.close();
      printWindow.print();
    }
  };

  // Settings handler
  const handleSaveSettings = async () => {
    try {
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: 'claudeApiKey', value: claudeApiKey }),
      });
      toast.success('Settings saved');
      setShowSettings(false);
    } catch {
      toast.error('Failed to save settings');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center">
                <Package className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900 dark:text-white">InvoiceIQ</h1>
                <p className="text-xs text-gray-500 dark:text-gray-400">AI-Powered Inventory Management</p>
              </div>
            </div>
            
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowSettings(true)}>
                <Settings className="w-4 h-4 mr-2" />
                Settings
              </Button>
              <Button variant="outline" size="sm" onClick={openReportsDialog}>
                <TrendingUp className="w-4 h-4 mr-2" />
                Reports
              </Button>
              <Button size="sm" onClick={openAddDialog}>
                <Plus className="w-4 h-4 mr-2" />
                Add Item
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 py-6">
        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-gradient-to-br from-emerald-500 to-teal-600 rounded-lg border border-emerald-400 p-4 text-white">
            <div className="text-sm text-emerald-100">Total Items in Inventory</div>
            <div className="text-3xl font-bold">{total}</div>
            <Button 
              variant="ghost" 
              size="sm" 
              onClick={fetchItems}
              className="mt-2 text-emerald-100 hover:text-white hover:bg-emerald-600/50"
            >
              <Download className="w-3 h-3 mr-1 rotate-180" /> Refresh
            </Button>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <div className="text-sm text-gray-500 dark:text-gray-400">Local Purchases</div>
            <div className="text-2xl font-bold text-emerald-600">
              {items.filter(i => i.purchaseType === 'Local').length}
            </div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <div className="text-sm text-gray-500 dark:text-gray-400">Head Office</div>
            <div className="text-2xl font-bold text-blue-600">
              {items.filter(i => i.purchaseType === 'Head Office').length}
            </div>
          </div>
          <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4">
            <div className="text-sm text-gray-500 dark:text-gray-400">Price Changes (30d)</div>
            <div className="text-2xl font-bold text-amber-600">{priceChanges.length || '-'}</div>
          </div>
        </div>

        {/* Toolbar */}
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 p-4 mb-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
              <Input
                placeholder="Search by MRN, description, vehicle, invoice..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-10"
              />
            </div>
            
            <Select value={purchaseType} onValueChange={(v) => { setPurchaseType(v === 'all' ? '' : v); setPage(1); }}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="Local">Local</SelectItem>
                <SelectItem value="Head Office">Head Office</SelectItem>
              </SelectContent>
            </Select>

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setShowScanner(true)}>
                <ScanLine className="w-4 h-4 mr-2" />
                AI Scan
              </Button>
              <Button variant="outline" onClick={() => setShowImport(true)}>
                <Upload className="w-4 h-4 mr-2" />
                Import
              </Button>
              <Button variant="outline" onClick={handleExport}>
                <Download className="w-4 h-4 mr-2" />
                Export
              </Button>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="bg-white dark:bg-gray-800 rounded-lg border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="cursor-pointer" onClick={() => { setSortBy('mrn'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                    MRN {sortBy === 'mrn' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="cursor-pointer" onClick={() => { setSortBy('currentPrice'); setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc'); }}>
                    Price {sortBy === 'currentPrice' && (sortOrder === 'asc' ? '↑' : '↓')}
                  </TableHead>
                  <TableHead>Vehicle</TableHead>
                  <TableHead>Invoice</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="w-12"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto" />
                    </TableCell>
                  </TableRow>
                ) : items.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8 text-gray-500">
                      No items found. Add items manually or import from Excel.
                    </TableCell>
                  </TableRow>
                ) : (
                  items.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">{item.mrn}</TableCell>
                      <TableCell className="max-w-xs truncate">{item.description}</TableCell>
                      <TableCell>
                        <Badge variant={item.purchaseType === 'Local' ? 'default' : 'secondary'}>
                          {item.purchaseType}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono">{item.currentPrice.toFixed(2)}</TableCell>
                      <TableCell>{item.vehicleNumber || '-'}</TableCell>
                      <TableCell>{item.invoiceNumber || '-'}</TableCell>
                      <TableCell>{item.supplier || '-'}</TableCell>
                      <TableCell>{new Date(item.date).toLocaleDateString()}</TableCell>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon">
                              <MoreHorizontal className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => openEditDialog(item)}>
                              <Pencil className="w-4 h-4 mr-2" /> Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => openHistoryDialog(item)}>
                              <History className="w-4 h-4 mr-2" /> Price History
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => handlePrint(item)}>
                              <Printer className="w-4 h-4 mr-2" /> Print
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem 
                              className="text-red-600"
                              onClick={() => { setItemToDelete(item); setShowDeleteConfirm(true); }}
                            >
                              <Trash2 className="w-4 h-4 mr-2" /> Delete
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-gray-200 dark:border-gray-700">
              <div className="text-sm text-gray-500">
                Showing {((page - 1) * 20) + 1} to {Math.min(page * 20, total)} of {total} items
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 mt-auto">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between text-sm text-gray-500">
            <span>InvoiceIQ - AI-Powered Inventory Management</span>
            <span>All data stored locally</span>
          </div>
        </div>
      </footer>

      {/* Add/Edit Dialog */}
      <Dialog open={showAddEdit} onOpenChange={setShowAddEdit}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{currentItem ? 'Edit Item' : 'Add New Item'}</DialogTitle>
            <DialogDescription>
              {currentItem ? 'Update item details. Price changes will be logged.' : 'Add a new item to your inventory.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>MRN *</Label>
                <Input
                  value={formData.mrn}
                  onChange={(e) => setFormData({ ...formData, mrn: e.target.value })}
                  placeholder="MRN-001"
                />
              </div>
              <div>
                <Label>Price *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.currentPrice}
                  onChange={(e) => setFormData({ ...formData, currentPrice: e.target.value })}
                  placeholder="0.00"
                />
              </div>
            </div>
            <div>
              <Label>Description *</Label>
              <Input
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Item description"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Purchase Type</Label>
                <Select
                  value={formData.purchaseType}
                  onValueChange={(v) => setFormData({ ...formData, purchaseType: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Local">Local</SelectItem>
                    <SelectItem value="Head Office">Head Office</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Vehicle Number</Label>
                <Input
                  value={formData.vehicleNumber}
                  onChange={(e) => setFormData({ ...formData, vehicleNumber: e.target.value })}
                  placeholder="KA-01-1234"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>GRN Number</Label>
                <Input
                  value={formData.grnNumber}
                  onChange={(e) => setFormData({ ...formData, grnNumber: e.target.value })}
                  placeholder="GRN-001"
                />
              </div>
              <div>
                <Label>Invoice Number</Label>
                <Input
                  value={formData.invoiceNumber}
                  onChange={(e) => setFormData({ ...formData, invoiceNumber: e.target.value })}
                  placeholder="INV-001"
                />
              </div>
            </div>
            <div>
              <Label>Supplier</Label>
              <Input
                value={formData.supplier}
                onChange={(e) => setFormData({ ...formData, supplier: e.target.value })}
                placeholder="Supplier name"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAddEdit(false)}>Cancel</Button>
            <Button onClick={handleSubmit}>{currentItem ? 'Update' : 'Add'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AI Scanner Dialog */}
      <Dialog open={showScanner} onOpenChange={(open) => { 
        setShowScanner(open); 
        if (!open) { 
          setScanFiles([]); 
          setInvoiceFile(null);
          setMrnFile(null);
          setGrnFile(null);
          setScanResult(null); 
          setScanProgress({ current: 0, total: 0 });
        } 
      }}>
        <DialogContent className="sm:max-w-4xl h-[90vh] flex flex-col p-0 gap-0">
          <DialogHeader className="p-6 pb-2 flex-shrink-0 border-b">
            <DialogTitle className="flex items-center gap-2">
              <ScanLine className="w-5 h-5" />
              AI Invoice Scanner
            </DialogTitle>
            <DialogDescription>
              Upload invoice documents to automatically extract items using AI.
            </DialogDescription>
          </DialogHeader>
          
          <div className="flex-1 overflow-y-auto p-6 pt-4">
            {!scanResult ? (
              <>
                {/* Mode Selector */}
                <div className="flex gap-2 p-1 bg-gray-100 dark:bg-gray-800 rounded-lg">
                  <Button
                    variant={scanMode === 'combined' ? 'default' : 'ghost'}
                    size="sm"
                    className="flex-1"
                    onClick={() => setScanMode('combined')}
                  >
                    3-Document Scan (Invoice + MRN + GRN)
                  </Button>
                  <Button
                    variant={scanMode === 'single' ? 'default' : 'ghost'}
                    size="sm"
                    className="flex-1"
                    onClick={() => setScanMode('single')}
                  >
                    Single / Bulk Upload
                  </Button>
                </div>

                {scanMode === 'combined' ? (
                  /* 3-Document Upload */
                  <>
                    <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg p-3 mb-4">
                      <p className="text-sm text-amber-800 dark:text-amber-200">
                        <strong>Tip:</strong> The GRN document contains ALL items. Upload at least the GRN for best results.
                        Invoice provides supplier/price info, MRN provides reference numbers.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      {/* Invoice */}
                      <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-4 text-center">
                        <FileText className="w-8 h-8 mx-auto text-blue-500 mb-2" />
                        <p className="text-sm font-medium mb-1">Invoice</p>
                        <p className="text-xs text-gray-500 mb-2">Invoice number, supplier, prices</p>
                        <Input
                          type="file"
                          accept="image/*,.pdf"
                          onChange={(e) => setInvoiceFile(e.target.files?.[0] || null)}
                          className="text-xs"
                        />
                        {invoiceFile && (
                          <div className="flex items-center justify-center gap-1 mt-2">
                            <Check className="w-3 h-3 text-emerald-500" />
                            <p className="text-xs text-emerald-600 truncate">{invoiceFile.name}</p>
                          </div>
                        )}
                      </div>

                      {/* MRN */}
                      <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-4 text-center">
                        <FileText className="w-8 h-8 mx-auto text-amber-500 mb-2" />
                        <p className="text-sm font-medium mb-1">MRN</p>
                        <p className="text-xs text-gray-500 mb-2">Material Reference Numbers</p>
                        <Input
                          type="file"
                          accept="image/*,.pdf"
                          onChange={(e) => setMrnFile(e.target.files?.[0] || null)}
                          className="text-xs"
                        />
                        {mrnFile && (
                          <div className="flex items-center justify-center gap-1 mt-2">
                            <Check className="w-3 h-3 text-emerald-500" />
                            <p className="text-xs text-emerald-600 truncate">{mrnFile.name}</p>
                          </div>
                        )}
                      </div>

                      {/* GRN - Required indicator */}
                      <div className={`border-2 border-dashed rounded-lg p-4 text-center transition-colors ${
                        grnFile
                          ? 'border-emerald-400 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-900/20'
                          : 'border-emerald-300 dark:border-emerald-700'
                      }`}>
                        <div className="flex items-center justify-center gap-2 mb-2">
                          <FileText className="w-8 h-8 text-emerald-500" />
                          <Badge variant="default" className="text-xs">Required</Badge>
                        </div>
                        <p className="text-sm font-medium mb-1">GRN</p>
                        <p className="text-xs text-gray-500 mb-2">Goods Receipt - ALL items</p>
                        <Input
                          type="file"
                          accept="image/*,.pdf"
                          onChange={(e) => setGrnFile(e.target.files?.[0] || null)}
                          className="text-xs"
                        />
                        {grnFile && (
                          <div className="flex items-center justify-center gap-1 mt-2">
                            <Check className="w-3 h-3 text-emerald-500" />
                            <p className="text-xs text-emerald-600 truncate">{grnFile.name}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </>
                ) : (
                  /* Single/Bulk Upload */
                  <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-8 text-center">
                    <Upload className="w-12 h-12 mx-auto text-gray-400 mb-4" />
                    <p className="text-gray-600 dark:text-gray-400 mb-2">
                      Upload invoice images or PDFs to extract items
                    </p>
                    <p className="text-sm text-gray-500 mb-4">
                      Supports multiple files: JPG, PNG images and multi-page PDFs
                    </p>
                    <Input
                      type="file"
                      accept="image/*,.pdf"
                      multiple
                      onChange={(e) => {
                        const files = Array.from(e.target.files || []);
                        setScanFiles(files);
                      }}
                      className="max-w-sm mx-auto"
                    />
                    {scanFiles.length > 0 && (
                      <div className="mt-4 text-left max-w-sm mx-auto">
                        <p className="text-sm font-medium mb-2">Selected files ({scanFiles.length}):</p>
                        <div className="max-h-32 overflow-y-auto space-y-1">
                          {scanFiles.map((file, index) => (
                            <div key={index} className="flex items-center justify-between text-sm bg-gray-100 dark:bg-gray-800 rounded px-2 py-1">
                              <span className="truncate flex-1">{file.name}</span>
                              <span className="text-gray-500 ml-2">({(file.size / 1024 / 1024).toFixed(1)}MB)</span>
                              <Button
                                variant="ghost" 
                                size="icon" 
                                className="h-6 w-6 ml-1"
                                onClick={() => {
                                  const newFiles = [...scanFiles];
                                  newFiles.splice(index, 1);
                                  setScanFiles(newFiles);
                                }}
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-4">
                {/* Success Banner */}
                <div className="bg-emerald-100 dark:bg-emerald-900/30 border border-emerald-300 dark:border-emerald-700 rounded-lg p-4 text-center">
                  <Check className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
                  <h3 className="text-lg font-semibold text-emerald-800 dark:text-emerald-200">
                    Scan Complete!
                  </h3>
                  <p className="text-emerald-700 dark:text-emerald-300">
                    {scanResult.items.length} items extracted and ready to add to inventory.
                  </p>
                  <p className="text-sm text-emerald-600 dark:text-emerald-400 mt-1">
                    Review items below, then click "Confirm & Add Items" to save.
                  </p>
                </div>
                
                {/* Results Header */}
                <div className="flex items-center justify-between bg-emerald-50 dark:bg-emerald-900/20 p-3 rounded-lg sticky top-0 z-10">
                  <div className="flex items-center gap-4">
                    <Badge variant="default" className="bg-emerald-600">
                      {scanResult.items.length} items extracted
                    </Badge>
                    {scanResult.invoiceNumber && (
                      <span className="text-sm">Invoice: <strong>{scanResult.invoiceNumber}</strong></span>
                    )}
                    {scanResult.supplier && (
                      <span className="text-sm">Supplier: <strong>{scanResult.supplier}</strong></span>
                    )}
                    {scanResult.grnNumber && (
                      <span className="text-sm">GRN: <strong>{scanResult.grnNumber}</strong></span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => { 
                      const newItems = scanResult.items.map(i => ({ ...i, confirmed: true }));
                      setScanResult({ ...scanResult, items: newItems });
                    }}>
                      Select All
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => { 
                      const newItems = scanResult.items.map(i => ({ ...i, confirmed: false }));
                      setScanResult({ ...scanResult, items: newItems });
                    }}>
                      Deselect All
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => { setScanResult(null); setScanFiles([]); }}>
                      Scan More
                    </Button>
                  </div>
                </div>
                
                {/* Scrollable Items Table */}
                <div className="border rounded-lg overflow-hidden">
                  <ScrollArea className="h-[400px]">
                    <Table>
                      <TableHeader className="sticky top-0 bg-gray-100 dark:bg-gray-800 z-10">
                        <TableRow>
                          <TableHead className="w-10">
                            <span className="sr-only">Select</span>
                          </TableHead>
                          <TableHead className="w-28">MRN</TableHead>
                          <TableHead>Description</TableHead>
                          <TableHead className="w-28">Price</TableHead>
                          <TableHead className="w-32">Type</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                      {scanResult.items.map((item, index) => (
                        <TableRow key={index} className={!item.confirmed ? 'opacity-50' : ''}>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                const newItems = [...scanResult.items];
                                newItems[index].confirmed = !newItems[index].confirmed;
                                setScanResult({ ...scanResult, items: newItems });
                              }}
                            >
                              {item.confirmed ? (
                                <Check className="w-4 h-4 text-emerald-500" />
                              ) : (
                                <X className="w-4 h-4 text-red-500" />
                              )}
                            </Button>
                          </TableCell>
                          <TableCell>
                            <Input
                              value={item.mrn}
                              onChange={(e) => {
                                const newItems = [...scanResult.items];
                                newItems[index].mrn = e.target.value;
                                setScanResult({ ...scanResult, items: newItems });
                              }}
                              className="w-24"
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              value={item.description}
                              onChange={(e) => {
                                const newItems = [...scanResult.items];
                                newItems[index].description = e.target.value;
                                setScanResult({ ...scanResult, items: newItems });
                              }}
                            />
                          </TableCell>
                          <TableCell>
                            <Input
                              type="number"
                              value={item.price}
                              onChange={(e) => {
                                const newItems = [...scanResult.items];
                                newItems[index].price = parseFloat(e.target.value) || 0;
                                setScanResult({ ...scanResult, items: newItems });
                              }}
                              className="w-24"
                            />
                          </TableCell>
                          <TableCell>
                            <Select
                              value={item.purchaseType}
                              onValueChange={(v) => {
                                const newItems = [...scanResult.items];
                                newItems[index].purchaseType = v;
                                setScanResult({ ...scanResult, items: newItems });
                              }}
                            >
                              <SelectTrigger className="w-32">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Local">Local</SelectItem>
                                <SelectItem value="Head Office">Head Office</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>
              </div>
            )}
          </div>

          <DialogFooter className="flex-shrink-0 p-4 border-t bg-gray-50 dark:bg-gray-900">
            <Button variant="outline" onClick={() => { 
              setShowScanner(false); 
              setScanFiles([]); 
              setInvoiceFile(null);
              setMrnFile(null);
              setGrnFile(null);
              setScanResult(null); 
            }}>
              Cancel
            </Button>
            {!scanResult ? (
              <Button 
                onClick={handleScanUpload} 
                disabled={
                  scanning || 
                  (scanMode === 'combined' 
                    ? !invoiceFile && !mrnFile && !grnFile 
                    : scanFiles.length === 0
                  )
                }
              >
                {scanning && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {scanning 
                  ? `Processing... (${scanProgress.current}/${scanProgress.total})` 
                  : scanMode === 'combined'
                    ? 'Scan Documents'
                    : `Scan ${scanFiles.length > 0 ? `${scanFiles.length} File${scanFiles.length > 1 ? 's' : ''}` : 'Invoice'}`
                }
              </Button>
            ) : (
              <Button 
                onClick={handleConfirmScan}
                className="bg-emerald-600 hover:bg-emerald-700 text-lg py-6 px-8 font-semibold"
                size="lg"
              >
                <Check className="w-5 h-5 mr-2" />
                Confirm & Add {scanResult.items.filter(i => i.confirmed).length} Items
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Import Dialog */}
      <Dialog open={showImport} onOpenChange={setShowImport}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Import from Excel/CSV</DialogTitle>
            <DialogDescription>
              Import your existing inventory data from a CSV file.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-lg p-8 text-center">
              <FileSpreadsheet className="w-12 h-12 mx-auto text-gray-400 mb-4" />
              <p className="text-gray-600 dark:text-gray-400 mb-4">
                Upload a CSV file with columns: MRN, Description, Price, Purchase Type, etc.
              </p>
              <Input
                type="file"
                accept=".csv"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleImportFile(file);
                }}
                className="max-w-sm mx-auto"
              />
            </div>

            {importPreview.length > 0 && (
              <div>
                <h4 className="font-medium mb-2">Preview (first 5 rows)</h4>
                <ScrollArea className="max-h-48">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {Object.keys(importPreview[0]).map(key => (
                          <TableHead key={key}>{key}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {importPreview.map((row, i) => (
                        <TableRow key={i}>
                          {Object.values(row).map((val, j) => (
                            <TableCell key={j}>{String(val)}</TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowImport(false); setImportFile(null); setImportPreview([]); }}>
              Cancel
            </Button>
            <Button onClick={handleImport} disabled={!importFile || importing}>
              {importing && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {importing ? 'Importing...' : 'Import'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Price History Dialog */}
      <Dialog open={showHistory} onOpenChange={setShowHistory}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Price History - {historyItem?.mrn}</DialogTitle>
            <DialogDescription>
              {historyItem?.description}
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            <div className="flex items-center justify-between p-4 bg-emerald-50 dark:bg-emerald-900/20 rounded-lg">
              <div>
                <div className="text-sm text-gray-500">Current Price</div>
                <div className="text-2xl font-bold">{historyItem?.currentPrice.toFixed(2)}</div>
              </div>
              <Badge>Invoice: {historyItem?.invoiceNumber || 'N/A'}</Badge>
            </div>

            {historyItem?.priceHistory && historyItem.priceHistory.length > 0 ? (
              <div>
                <h4 className="font-medium mb-2">Previous Prices</h4>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Price</TableHead>
                      <TableHead>Invoice</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {historyItem.priceHistory.map((h) => (
                      <TableRow key={h.id}>
                        <TableCell>{new Date(h.date).toLocaleDateString()}</TableCell>
                        <TableCell className="font-mono">{h.price.toFixed(2)}</TableCell>
                        <TableCell>{h.invoiceNumber || '-'}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <p className="text-center text-gray-500 py-4">No price history available</p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Reports Dialog */}
      <Dialog open={showReports} onOpenChange={setShowReports}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5" />
              Price Change Report (Last 30 Days)
            </DialogTitle>
          </DialogHeader>
          
          <ScrollArea className="max-h-[60vh]">
            {priceChanges.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>MRN</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Old Price</TableHead>
                    <TableHead>New Price</TableHead>
                    <TableHead>Change</TableHead>
                    <TableHead>Date</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {priceChanges.map((change, i) => {
                    const priceDiff = change.newPrice - change.oldPrice;
                    const percentChange = ((priceDiff / change.oldPrice) * 100).toFixed(1);
                    return (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{change.mrn}</TableCell>
                        <TableCell className="max-w-xs truncate">{change.description}</TableCell>
                        <TableCell className="font-mono">{change.oldPrice.toFixed(2)}</TableCell>
                        <TableCell className="font-mono">{change.newPrice.toFixed(2)}</TableCell>
                        <TableCell>
                          <Badge variant={priceDiff >= 0 ? 'default' : 'destructive'}>
                            {priceDiff >= 0 ? '+' : ''}{percentChange}%
                          </Badge>
                        </TableCell>
                        <TableCell>{new Date(change.date).toLocaleDateString()}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-8 text-gray-500">
                No price changes in the last 30 days
              </div>
            )}
          </ScrollArea>
        </DialogContent>
      </Dialog>

      {/* Settings Dialog */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Settings</DialogTitle>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div className="p-4 bg-amber-50 dark:bg-amber-900/20 rounded-lg">
              <h4 className="font-medium mb-2">Note</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">
                This application uses built-in AI capabilities for invoice scanning. 
                No API key is required - the AI features work out of the box.
              </p>
            </div>
            
            <div>
              <Label>Offline Mode</Label>
              <p className="text-sm text-gray-500 mt-1">
                All data is stored locally in your browser. The AI scanner requires an internet connection.
              </p>
            </div>
          </div>

          <DialogFooter>
            <Button onClick={() => setShowSettings(false)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Item?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete &quot;{itemToDelete?.mrn}&quot;? This action cannot be undone.
              The price history will also be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

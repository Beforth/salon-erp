import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import { productService } from '@/services/product.service'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { useFitRows } from '@/hooks/useFitRows'
import { useDebounced } from '@/hooks/useDebounced'
import { Badge } from '@/components/ui/badge'
import { formatCurrency } from '@/lib/utils'
import {
  Plus,
  Loader2,
  Edit,
  Trash2,
  AlertTriangle,
  ScanLine,
  Printer,
} from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { toast } from 'sonner'
import { confirmAction } from '@/lib/dialogs'
import { useCan } from '@/lib/permissions'
import Can from '@/components/auth/Can'

function ProductsPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useSelector((state) => state.auth)
  const can = useCan()
  const canManageProducts = can('products.manage')
  const canDelete = can('products.delete')

  const [searchText, setSearchText] = useState('')
  const search = useDebounced(searchText.trim())
  const [page, setPage] = useState(1)
  const fit = useFitRows()
  const { pageSize } = fit
  useEffect(() => { setPage(1) }, [search, pageSize])
  const [selectedIds, setSelectedIds] = useState(new Set())
  const [scanModalOpen, setScanModalOpen] = useState(false)
  const [scanBarcode, setScanBarcode] = useState('')
  const [scanResult, setScanResult] = useState(null)
  const [scanLoading, setScanLoading] = useState(false)

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['products', { page, search, limit: pageSize }],
    queryFn: () => productService.getProducts({ page, limit: pageSize, search }),
    enabled: pageSize != null,
    placeholderData: (prev) => prev,
  })

  const products = data?.data || []
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 }

  const deleteMutation = useMutation({
    mutationFn: productService.deleteProduct,
    onSuccess: () => {
      toast.success('Product deleted successfully')
      queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (error) => {
      toast.error(error.response?.data?.error?.message || 'Failed to delete product')
    },
  })

  const handlePrintBarcodes = () => {
    const selected = products.filter((p) => selectedIds.has(p.product_id))
    if (selected.length === 0) return toast.error('No products selected')

    const labelHtml = selected.map((p) => `
      <div style="border:1px dashed #ccc;padding:8px;margin:4px;display:inline-block;text-align:center;font-family:monospace;">
        <div style="font-size:12px;font-weight:bold;">${p.product_name}</div>
        ${p.barcode ? `<div style="font-size:18px;letter-spacing:3px;margin:4px 0;">${p.barcode}</div>` : ''}
        <div style="font-size:11px;">${formatCurrency(p.selling_price || p.mrp)}</div>
      </div>
    `).join('')

    const printWindow = window.open('', '_blank')
    printWindow.document.write(`
      <!DOCTYPE html><html><head><title>Barcodes</title>
      <style>@page{margin:5mm}body{font-family:monospace;}</style>
      </head><body>${labelHtml}</body></html>
    `)
    printWindow.document.close()
    printWindow.focus()
    setTimeout(() => { printWindow.print(); printWindow.close() }, 300)
  }

  const toggleSelected = (id) => setSelectedIds((prev) => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id); else next.add(id)
    return next
  })
  const askDelete = async (product) => {
    if (await confirmAction('Are you sure you want to delete this product?')) deleteMutation.mutate(product.product_id)
  }
  const openEdit = (product) => navigate(`/products/${product.product_id}/edit`)

  return (
    <DataList
      fit={fit}
      title="Products"
      subtitle="Manage your product catalog."
      headerActions={
        <>
          <Button size="sm" variant="outline" onClick={() => setScanModalOpen(true)}>
            <ScanLine className="mr-1.5 h-4 w-4" />Scan<Kbd className="ml-2">s</Kbd>
          </Button>
          {selectedIds.size > 0 && (
            <Button size="sm" variant="outline" onClick={handlePrintBarcodes}>
              <Printer className="mr-1.5 h-4 w-4" />Print barcodes ({selectedIds.size})<Kbd className="ml-2">p</Kbd>
            </Button>
          )}
          <Can permission="products.manage">
            <Button size="sm" onClick={() => navigate('/products/new')}>
              <Plus className="mr-1.5 h-4 w-4" />Add product<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
            </Button>
          </Can>
        </>
      }
      search={{ value: searchText, onChange: setSearchText, placeholder: 'Search products...' }}
      columns={[
        {
          header: (
            <input
              type="checkbox"
              aria-label="Select all on this page"
              checked={products.length > 0 && products.every((p) => selectedIds.has(p.product_id))}
              onChange={(e) => setSelectedIds(e.target.checked ? new Set(products.map((p) => p.product_id)) : new Set())}
            />
          ),
          className: 'w-10', actions: true, wrap: true,
          cell: (p) => (
            <input type="checkbox" aria-label={`Select ${p.product_name}`} checked={selectedIds.has(p.product_id)} onChange={() => toggleSelected(p.product_id)} />
          ),
        },
        {
          header: 'Product', className: 'font-medium',
          cell: (p) => (<>{p.product_name}{p.parent_sku?.name && <span className="ml-2 text-xs font-normal text-muted-foreground">{p.parent_sku.name}</span>}</>),
        },
        { header: 'Type', wrap: true, cell: (p) => <Badge variant={p.product_type === 'retail' ? 'default' : 'secondary'} className="text-[10px]">{p.product_type}</Badge> },
        { header: 'Barcode', className: 'font-mono text-[13px]', cell: (p) => p.barcode || <span className="text-gray-400">—</span> },
        { header: 'Price', className: 'text-right tabular-nums', cell: (p) => formatCurrency(p.selling_price || p.mrp) },
        { header: 'Cost', className: 'text-right tabular-nums text-muted-foreground', cell: (p) => (p.cost_price ? formatCurrency(p.cost_price) : '—') },
        {
          header: 'Stock', className: 'text-right tabular-nums', wrap: true,
          cell: (p) => (
            <span className={`inline-flex items-center justify-end gap-1.5 ${p.is_low_stock ? 'font-bold text-red-600' : ''}`}>
              {p.is_low_stock && <AlertTriangle className="h-4 w-4" />}{p.total_stock}
            </span>
          ),
        },
        { header: 'Status', wrap: true, cell: (p) => <Badge variant={p.is_active ? 'success' : 'secondary'}>{p.is_active ? 'Active' : 'Inactive'}</Badge> },
        ...(canManageProducts || canDelete ? [{
          header: 'Actions', className: 'text-right', actions: true, wrap: true,
          cell: (p) => (
            <>
              {canManageProducts && <Button variant="ghost" size="sm" aria-label={`Edit ${p.product_name}`} onClick={() => openEdit(p)}><Edit className="h-4 w-4" /></Button>}
              {canDelete && <Button variant="ghost" size="sm" aria-label={`Delete ${p.product_name}`} onClick={() => askDelete(p)}><Trash2 className="h-4 w-4 text-red-500" /></Button>}
            </>
          ),
        }] : []),
      ]}
      rows={products}
      rowKey={(p) => p.product_id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Could not load products. Try again."
      emptyTitle="No products yet"
      emptyHint={canManageProducts ? 'Press a to add your first product.' : undefined}
      filtered={!!search}
      onClearFilters={() => setSearchText('')}
      paging={{ page, totalPages: pagination.totalPages, total: pagination.total, setPage }}
      onOpen={canManageProducts ? openEdit : undefined}
      actions={{
        ' ': { run: (p) => toggleSelected(p.product_id), label: 'select' },
        ...(canManageProducts ? { e: { run: openEdit, label: 'edit' } } : {}),
        ...(canDelete ? { x: { run: askDelete, label: 'delete' } } : {}),
      }}
      global={{
        s: { run: () => setScanModalOpen(true), label: 'scan' },
        ...(selectedIds.size > 0 ? { p: { run: handlePrintBarcodes, label: 'print selected' } } : {}),
        ...(canManageProducts ? { a: { run: () => navigate('/products/new'), label: 'add product' } } : {}),
      }}
      noun="products"
    >
      <Dialog open={scanModalOpen} onOpenChange={(open) => { setScanModalOpen(open); if (!open) { setScanBarcode(''); setScanResult(null) } }}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Scan Product Barcode</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <Input
              autoFocus
              placeholder="Scan or type barcode..."
              value={scanBarcode}
              onChange={(e) => setScanBarcode(e.target.value)}
              className="font-mono"
              onKeyDown={async (e) => {
                if (e.key === 'Enter' && scanBarcode.trim()) {
                  setScanLoading(true)
                  setScanResult(null)
                  try {
                    const res = await productService.getByBarcode(scanBarcode.trim())
                    setScanResult(res?.data || res)
                  } catch {
                    setScanResult(null)
                    toast.error('Product not found')
                  }
                  setScanLoading(false)
                }
              }}
            />
            {scanLoading && (
              <div className="flex justify-center py-4">
                <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
              </div>
            )}
            {scanResult && (
              <Card>
                <CardContent className="py-3">
                  <div className="font-medium text-lg">{scanResult.product_name || scanResult.name}</div>
                  {scanResult.barcode && <div className="text-sm text-gray-500 font-mono">{scanResult.barcode}</div>}
                  <div className="flex gap-4 mt-2 text-sm">
                    <span>Price: <span className="font-semibold">{formatCurrency(scanResult.selling_price || scanResult.mrp)}</span></span>
                    <span>Stock: <span className="font-semibold">{scanResult.total_stock ?? '—'}</span></span>
                  </div>
                  {canManageProducts && scanResult.product_id && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="mt-3"
                      onClick={() => {
                        setScanModalOpen(false)
                        navigate(`/products/${scanResult.product_id}/edit`)
                      }}
                    >
                      Edit product
                    </Button>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </DataList>
  )
}

export default ProductsPage

import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { inventoryService } from '@/services/inventory.service'
import { productService } from '@/services/product.service'
import { branchService } from '@/services/branch.service'
import { reportsService } from '@/services/reports.service'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { usePaged } from '@/components/ui/pager'
import { useFitRows } from '@/hooks/useFitRows'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  AlertTriangle,
  ArrowRightLeft,
  Droplets,
  Loader2,
  Minus,
  Plus,
  Printer,
  Scale,
  ScanLine,
  Trash2,
  Warehouse,
} from 'lucide-react'
import TakeInUseModal from '@/components/modals/TakeInUseModal'
import ContainerCheckDialog from '@/components/modals/ContainerCheckDialog'
import BarcodeImage from '@/components/BarcodeImage'
import { printOpenBottleLabel, DEFAULT_LABEL_SIZE } from '@/lib/barcodePrint'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { toast } from 'sonner'
import { SelectField } from '@/components/ui/select-field'
import { confirmAction } from '@/lib/dialogs'

const emptyAdjustData = {
  product_id: '',
  location_id: '',
  quantity: '',
  adjustment_type: 'add',
  reason: '',
}

function formatDate(value) {
  if (!value) return '-'
  return new Date(value).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })
}

function formatDateTime(value) {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function InventoryPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { user } = useSelector((state) => state.auth)
  const [page, setPage] = useState(1)
  const fit = useFitRows()
  const { pageSize } = fit
  const [activeTab, setActiveTab] = useState('stock')
  const [selectedLocation, setSelectedLocation] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [showAdjustModal, setShowAdjustModal] = useState(false)
  const [adjustData, setAdjustData] = useState(emptyAdjustData)
  const [showTakeInUseModal, setShowTakeInUseModal] = useState(false)
  const [takeInUseWithCamera, setTakeInUseWithCamera] = useState(false)
  const [inUseBranchId, setInUseBranchId] = useState(user?.branchId || '')
  const [viewInUseContainer, setViewInUseContainer] = useState(null)
  const [checkContainer, setCheckContainer] = useState(null)

  const { data: inUseDetailData, isLoading: loadingInUseDetail } = useQuery({
    queryKey: ['bottle-lifecycle-detail', viewInUseContainer?.open_container_id],
    queryFn: () => reportsService.getBottleLifecycleDetail(viewInUseContainer.open_container_id),
    enabled: !!viewInUseContainer?.open_container_id,
  })
  const inUseDetail = inUseDetailData?.data || inUseDetailData

  const { data: inventoryData, isLoading, isFetching, error }  = useQuery({
    queryKey: ['inventory', { page, limit: pageSize, location_id: selectedLocation }],
    queryFn: () => inventoryService.getInventory({
      page,
      limit: pageSize,
      location_id: selectedLocation || undefined,
    }),
    enabled: pageSize != null,
    placeholderData: (prev) => prev,
  })

  const { data: locationsData } = useQuery({
    queryKey: ['inventory-locations'],
    queryFn: () => inventoryService.getLocations(),
  })

  const { data: productsData } = useQuery({
    queryKey: ['products-all'],
    queryFn: () => productService.getProducts({ limit: 1000 }),
  })

  const { data: lowStockData } = useQuery({
    queryKey: ['low-stock-products'],
    queryFn: () => productService.getLowStock(),
  })

  const { data: branchesData } = useQuery({
    queryKey: ['branches-active'],
    queryFn: () => branchService.getBranches({ is_active: 'true' }),
  })

  const { data: openContainersData, isLoading: loadingOpenContainers } = useQuery({
    queryKey: ['open-containers', inUseBranchId],
    queryFn: () => inventoryService.getOpenContainers({
      branch_id: inUseBranchId || undefined,
      status: 'active',
    }),
    enabled: !!inUseBranchId,
  })

  const inventory = inventoryData?.data || []
  const pagination = inventoryData?.pagination || { page: 1, totalPages: 1, total: 0 }
  const locations = locationsData?.data || []
  const products = productsData?.data || []
  const lowStockProducts = lowStockData?.data || []
  const branches = branchesData?.data || []
  const openContainers = openContainersData?.data || openContainersData || []
  useEffect(() => { setPage(1) }, [pageSize])
  const inUsePaged = usePaged(openContainers, pageSize ?? 20)

  const discardBottleMutation = useMutation({
    mutationFn: inventoryService.discardOpenContainer,
    onSuccess: () => {
      toast.success('Product removed from use')
      queryClient.invalidateQueries({ queryKey: ['open-containers'] })
    },
    onError: (error) => {
      toast.error(error.response?.data?.error?.message || 'Failed to discard bottle')
    },
  })

  const visibleInventory = useMemo(() => {
    const needle = search.trim().toLowerCase()
    return inventory.filter((item) => {
      const productName = item.product.product_name?.toLowerCase() || ''
      const barcode = item.product.barcode?.toLowerCase() || ''
      const locationName = item.location.location_name?.toLowerCase() || ''
      const matchesSearch = !needle || productName.includes(needle) || barcode.includes(needle) || locationName.includes(needle)
      const matchesStatus = statusFilter === 'all'
        || (statusFilter === 'low' && item.is_low_stock)
        || (statusFilter === 'reserved' && item.reserved_quantity > 0)
        || (statusFilter === 'available' && !item.is_low_stock)
      return matchesSearch && matchesStatus
    })
  }, [inventory, search, statusFilter])

  const summary = useMemo(() => {
    return inventory.reduce((acc, item) => {
      acc.onHand += item.quantity || 0
      acc.reserved += item.reserved_quantity || 0
      acc.available += item.available_quantity || 0
      if (item.is_low_stock) acc.lowStock += 1
      return acc
    }, { onHand: 0, reserved: 0, available: 0, lowStock: 0 })
  }, [inventory])

  const adjustMutation = useMutation({
    mutationFn: inventoryService.adjustStock,
    onSuccess: () => {
      toast.success('Stock adjusted successfully')
      queryClient.invalidateQueries({ queryKey: ['inventory'] })
      queryClient.invalidateQueries({ queryKey: ['low-stock-products'] })
      queryClient.invalidateQueries({ queryKey: ['products-all'] })
      setShowAdjustModal(false)
      setAdjustData(emptyAdjustData)
    },
    onError: (error) => {
      toast.error(error.response?.data?.error?.message || 'Failed to adjust stock')
    },
  })

  const openAdjustModal = (item, adjustmentType = 'add') => {
    setAdjustData({
      product_id: item?.product?.product_id || '',
      location_id: item?.location?.location_id || selectedLocation || '',
      quantity: '',
      adjustment_type: adjustmentType,
      reason: '',
    })
    setShowAdjustModal(true)
  }

  const handleAdjust = (e) => {
    e.preventDefault()
    const quantity = parseInt(adjustData.quantity, 10)
    if (!quantity && adjustData.adjustment_type !== 'set') {
      toast.error('Enter a quantity')
      return
    }
    if (!adjustData.reason.trim()) {
      toast.error('Reason is required for stock adjustments')
      return
    }
    adjustMutation.mutate({
      ...adjustData,
      quantity,
      reason: adjustData.reason.trim(),
    })
  }


  const printLabel = (c) => {
    printOpenBottleLabel(c, DEFAULT_LABEL_SIZE).catch(() => {
      toast.error('Failed to print label')
    })
  }
  const discardBottle = async (c) => {
    if (await confirmAction(`Stop tracking ${c.product_name} and mark as discarded?`)) {
      discardBottleMutation.mutate(c.open_container_id)
    }
  }
  const openTakeInUse = () => { if (inUseBranchId) { setTakeInUseWithCamera(false); setShowTakeInUseModal(true) } }
  // Phone flow: open straight on the camera, scan the sticker, confirm.
  const scanTakeInUse = () => { if (inUseBranchId) { setTakeInUseWithCamera(true); setShowTakeInUseModal(true) } }
  const addKey = 'ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground'

  const tabs = (
    <div className="inline-flex rounded-lg border bg-muted/40 p-0.5" role="tablist" aria-label="View">
      {[['stock', 'Stock by location', Warehouse], ['inuse', 'Products in use', Droplets]].map(([key, label, Icon]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={activeTab === key}
          onClick={() => setActiveTab(key)}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${activeTab === key ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
        >
          <Icon className="h-4 w-4" />{label}
        </button>
      ))}
    </div>
  )

  const modals = (
    <>
      <Dialog open={showAdjustModal} onOpenChange={setShowAdjustModal}>
        <DialogContent className="sm:max-w-[520px]">
          <DialogHeader>
            <DialogTitle>Adjust Stock</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAdjust} className="space-y-4">
            <div className="space-y-2">
              <Label>Product *</Label>
              <SelectField
                className="w-full h-10 px-3 border rounded-md bg-white"
                value={adjustData.product_id}
                onChange={(e) => setAdjustData({ ...adjustData, product_id: e.target.value })}
                required
              >
                <option value="">Select product</option>
                {products.map((p) => (
                  <option key={p.product_id} value={p.product_id}>
                    {p.product_name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="space-y-2">
              <Label>Location *</Label>
              <SelectField
                className="w-full h-10 px-3 border rounded-md bg-white"
                value={adjustData.location_id}
                onChange={(e) => setAdjustData({ ...adjustData, location_id: e.target.value })}
                required
              >
                <option value="">Select location</option>
                {locations.map((loc) => (
                  <option key={loc.location_id} value={loc.location_id}>
                    {loc.location_name}
                  </option>
                ))}
              </SelectField>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Action *</Label>
                <SelectField
                  className="w-full h-10 px-3 border rounded-md bg-white"
                  value={adjustData.adjustment_type}
                  onChange={(e) => setAdjustData({ ...adjustData, adjustment_type: e.target.value })}
                >
                  <option value="add">Add stock</option>
                  <option value="subtract">Remove stock</option>
                  <option value="set">Set counted quantity</option>
                </SelectField>
              </div>
              <div className="space-y-2">
                <Label>Quantity *</Label>
                <Input
                  type="number"
                  min="0"
                  value={adjustData.quantity}
                  onChange={(e) => setAdjustData({ ...adjustData, quantity: e.target.value })}
                  required
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Reason *</Label>
              <Input
                value={adjustData.reason}
                onChange={(e) => setAdjustData({ ...adjustData, reason: e.target.value })}
                placeholder="Physical count, damage, correction, opening stock"
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setShowAdjustModal(false)
                  setAdjustData(emptyAdjustData)
                }}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={adjustMutation.isPending}>
                {adjustMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Save Adjustment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <TakeInUseModal
        open={showTakeInUseModal}
        onOpenChange={setShowTakeInUseModal}
        defaultBranchId={inUseBranchId}
        startWithCamera={takeInUseWithCamera}
      />

      <ContainerCheckDialog
        container={checkContainer}
        onOpenChange={(open) => { if (!open) setCheckContainer(null) }}
        onSaved={(updated) => {
          // Keep an open detail window in step with the new remaining amount.
          setViewInUseContainer((v) => (v && v.open_container_id === updated?.open_container_id ? { ...v, ...updated } : v))
        }}
      />

      <Dialog open={!!viewInUseContainer} onOpenChange={(open) => { if (!open) setViewInUseContainer(null) }}>
        <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{viewInUseContainer?.product_name}</DialogTitle>
          </DialogHeader>
          {viewInUseContainer && (
            <div className="space-y-4 py-2">
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-xs text-gray-500">In use since</p>
                  <p className="font-medium">{formatDateTime(inUseDetail?.opened_at || viewInUseContainer.opened_at)}</p>
                  {(inUseDetail?.opened_by_name || viewInUseContainer.opened_by_name) && (
                    <p className="text-xs text-gray-400">
                      by {inUseDetail?.opened_by_name || viewInUseContainer.opened_by_name}
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-xs text-gray-500">Used so far</p>
                  <p className="font-medium font-mono">
                    {inUseDetail?.consumed_volume ?? viewInUseContainer.consumed_volume ?? 0}{' '}
                    / {viewInUseContainer.initial_volume} {viewInUseContainer.volume_unit}
                  </p>
                  <p className="text-xs text-gray-400">
                    {viewInUseContainer.remaining_volume} {viewInUseContainer.volume_unit} left
                  </p>
                </div>
              </div>
              <div className="rounded-lg border bg-white p-4 flex flex-col items-center gap-2">
                <BarcodeImage value={viewInUseContainer.barcode} className="w-full" />
                <p className="text-xs font-mono text-gray-500">{viewInUseContainer.barcode}</p>
              </div>
              {loadingInUseDetail ? (
                <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
              ) : (inUseDetail?.usage_log || []).length > 0 ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-gray-800">Usage history</p>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>When</TableHead>
                        <TableHead>Bill</TableHead>
                        <TableHead>Service</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inUseDetail.usage_log.map((log) => (
                        <TableRow key={log.log_id}>
                          <TableCell className="text-xs whitespace-nowrap">{formatDateTime(log.used_at)}</TableCell>
                          <TableCell className="font-mono text-xs whitespace-nowrap">{log.bill_number || '—'}</TableCell>
                          <TableCell className="text-sm">{log.service_name || log.item_name || '—'}</TableCell>
                          <TableCell className="text-right font-mono text-sm">{log.amount} {log.unit}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : (
                <p className="text-sm text-gray-400 italic text-center">No service usage recorded yet.</p>
              )}
              {(inUseDetail?.checks || []).length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <p className="text-sm font-medium text-gray-800">Expected vs actual</p>
                    {inUseDetail.measured_loss !== 0 && (
                      <p className={`text-xs font-medium ${inUseDetail.measured_loss > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                        {inUseDetail.measured_loss > 0 ? 'Lost' : 'Gained'} {Math.abs(inUseDetail.measured_loss)} {viewInUseContainer.volume_unit} in total
                      </p>
                    )}
                  </div>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>When</TableHead>
                        <TableHead className="text-right">Expected</TableHead>
                        <TableHead className="text-right">Actual</TableHead>
                        <TableHead className="text-right">Difference</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {inUseDetail.checks.map((ch) => (
                        <TableRow key={ch.check_id}>
                          <TableCell className="text-xs whitespace-nowrap">
                            {formatDateTime(ch.checked_at)}
                            {ch.checked_by_name && <span className="block text-gray-400">by {ch.checked_by_name}</span>}
                            {ch.notes && <span className="block text-gray-500">{ch.notes}</span>}
                          </TableCell>
                          <TableCell className="text-right font-mono text-sm">{ch.expected_volume} {ch.unit}</TableCell>
                          <TableCell className="text-right font-mono text-sm">{ch.actual_volume} {ch.unit}</TableCell>
                          <TableCell className={`text-right font-mono text-sm ${ch.difference > 0 ? 'text-rose-600' : ch.difference < 0 ? 'text-emerald-700' : ''}`}>
                            {ch.difference > 0 ? '−' : ch.difference < 0 ? '+' : ''}{Math.abs(ch.difference)} {ch.unit}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              <div className="flex justify-center gap-2">
                {viewInUseContainer.status !== 'empty' && viewInUseContainer.status !== 'discarded' && (
                  <Button variant="outline" size="sm" onClick={() => setCheckContainer(viewInUseContainer)}>
                    <Scale className="h-4 w-4 mr-1" />
                    Record actual
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    printOpenBottleLabel(viewInUseContainer, DEFAULT_LABEL_SIZE).catch(() => {
                      toast.error('Failed to print label')
                    })
                  }}
                >
                  <Printer className="h-4 w-4 mr-1" />
                  Print 50×25 label
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )

  if (activeTab === 'inuse') {
    return (
      <DataList
        key="inuse"
        fit={fit}
        title="Inventory Control"
        subtitle="Products in use: stock is in pieces; usage is tracked in ml/g per product. Take a piece in use, stick the barcode on it, and service recipes deduct from here."
        headerActions={
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={scanTakeInUse} disabled={!inUseBranchId}>
              <ScanLine className="mr-1.5 h-4 w-4" />Scan
            </Button>
            <Button size="sm" onClick={openTakeInUse} disabled={!inUseBranchId}>
              <Plus className="mr-1.5 h-4 w-4" />Take in use<Kbd className={addKey}>a</Kbd>
            </Button>
          </div>
        }
        tabs={tabs}
        filters={
          <SearchableSelect
            options={branches.map(b => ({ value: b.branch_id, label: b.name }))}
            value={inUseBranchId}
            onChange={setInUseBranchId}
            placeholder="Branch"
            triggerClassName="w-[200px] h-9"
          />
        }
        columns={[
          { header: 'Product', className: 'font-medium', cell: (c) => c.product_name },
          {
            header: 'Barcode', wrap: true, actions: true,
            cell: (c) => c.barcode ? (
              <button type="button" className="font-mono text-xs text-blue-600 hover:underline" onClick={() => setViewInUseContainer(c)}>{c.barcode}</button>
            ) : '—',
          },
          {
            header: 'Remaining', wrap: true,
            cell: (c) => <Badge variant="secondary">{c.remaining_volume} / {c.initial_volume} {c.volume_unit}</Badge>,
          },
          {
            header: 'Used', className: 'whitespace-nowrap',
            cell: (c) => (
              <>
                <span className="font-medium text-gray-800">{c.consumed_volume ?? (c.initial_volume - c.remaining_volume)} {c.volume_unit}</span>
                {(c.usage_count ?? 0) > 0 && (
                  <span className="ml-1 text-xs text-gray-500">({c.usage_count} service{c.usage_count !== 1 ? 's' : ''})</span>
                )}
              </>
            ),
          },
          {
            header: 'Expected vs actual', className: 'whitespace-nowrap',
            cell: (c) => (c.last_check ? (
              <span title={`Measured ${formatDateTime(c.last_check.checked_at)}${c.last_check.checked_by_name ? ` by ${c.last_check.checked_by_name}` : ''}`}>
                <span className="font-mono text-xs text-gray-600">{c.last_check.expected_volume} → {c.last_check.actual_volume} {c.last_check.unit}</span>
                {c.last_check.difference !== 0 && (
                  <span className={`ml-1 text-xs font-semibold ${c.last_check.difference > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                    ({c.last_check.difference > 0 ? '−' : '+'}{Math.abs(c.last_check.difference)})
                  </span>
                )}
              </span>
            ) : <span className="text-xs text-gray-400">Not measured</span>),
          },
          {
            header: 'In use since', className: 'whitespace-nowrap text-gray-500',
            cell: (c) => (
              <>
                {formatDateTime(c.opened_at)}
                {c.opened_by_name && <span className="ml-1 text-xs text-gray-400">by {c.opened_by_name}</span>}
              </>
            ),
          },
          {
            header: 'Actions', className: 'text-right', actions: true, wrap: true,
            cell: (c) => (
              <div className="flex justify-end gap-1">
                <Button variant="ghost" size="sm" title="Record actual amount left" aria-label="Record actual amount left" onClick={() => setCheckContainer(c)}>
                  <Scale className="h-4 w-4" />
                </Button>
                {c.barcode && (
                  <Button variant="ghost" size="sm" title="Print label" aria-label="Print label" onClick={() => printLabel(c)}>
                    <Printer className="h-4 w-4" />
                  </Button>
                )}
                <Button variant="ghost" size="sm" className="text-red-600 hover:text-red-700" aria-label="Discard" onClick={() => discardBottle(c)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ),
          },
        ]}
        rows={inUsePaged.pageItems}
        rowKey={(c) => c.open_container_id}
        isLoading={loadingOpenContainers}
        emptyTitle={inUseBranchId ? 'No products in use at this branch.' : 'Pick a branch'}
        emptyHint={inUseBranchId ? 'Press a to take a product in use.' : 'Choose a branch to see its products in use.'}
        paging={{ page: inUsePaged.page, totalPages: inUsePaged.totalPages, total: inUsePaged.total, setPage: inUsePaged.setPage }}
        onOpen={(c) => { if (c.barcode) setViewInUseContainer(c) }}
        actions={{
          p: { run: (c) => printLabel(c), label: 'print label', when: (c) => !!c.barcode },
          m: { run: (c) => setCheckContainer(c), label: 'record actual' },
          x: { run: discardBottle, label: 'discard' },
        }}
        global={{
          ...(inUseBranchId ? { a: { run: openTakeInUse, label: 'take in use' } } : {}),
          s: { run: () => setActiveTab('stock'), label: 'stock tab' },
        }}
        noun="products in use"
      >
        {modals}
      </DataList>
    )
  }

  const hasFilters = !!search.trim() || statusFilter !== 'all' || !!selectedLocation
  const clearFilters = () => { setSearch(''); setStatusFilter('all'); setSelectedLocation(''); setPage(1) }

  return (
    <DataList
      key="stock"
      fit={fit}
      title="Inventory Control"
      subtitle="Location-wise stock, reservations, low stock alerts, and adjustments."
      headerActions={
        <>
          <Button size="sm" variant="outline" onClick={() => navigate('/inventory/transfers')}>
            <ArrowRightLeft className="mr-1.5 h-4 w-4" />Stock Transfers<Kbd className="ml-2">t</Kbd>
          </Button>
          <Button size="sm" onClick={() => openAdjustModal(null, 'add')}>
            <Plus className="mr-1.5 h-4 w-4" />Adjust Stock<Kbd className={addKey}>a</Kbd>
          </Button>
        </>
      }
      tabs={tabs}
      summary={
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span><b className="tabular-nums">{summary.onHand}</b> <span className="text-muted-foreground">on hand</span></span>
          <span><b className="tabular-nums text-amber-700">{summary.reserved}</b> <span className="text-muted-foreground">reserved</span></span>
          <span><b className="tabular-nums text-green-700">{summary.available}</b> <span className="text-muted-foreground">available</span></span>
          <span><b className={`tabular-nums ${summary.lowStock > 0 ? 'text-red-600' : ''}`}>{summary.lowStock}</b> <span className="text-muted-foreground">low stock rows (page)</span></span>
          {lowStockProducts.length > 0 && (
            <button
              type="button"
              className="inline-flex items-center gap-1 text-red-700 hover:underline"
              onClick={() => { setStatusFilter('low'); setPage(1) }}
              title={lowStockProducts.slice(0, 6).map((p) => `${p.product_name} @ ${p.location?.location_name || 'Unknown location'}: ${p.available_quantity ?? p.total_stock} / need ${p.reorder_level}`).join('\n')}
            >
              <AlertTriangle className="h-3.5 w-3.5" />{lowStockProducts.length} low stock products: show
            </button>
          )}
        </span>
      }
      search={{ value: search, onChange: setSearch, placeholder: 'Search product, barcode, or location' }}
      filters={
        <>
          <SelectField
            className="h-9 w-[200px] rounded-md border bg-white px-3 text-sm"
            value={selectedLocation}
            onChange={(e) => { setSelectedLocation(e.target.value); setPage(1) }}
          >
            <option value="">All locations</option>
            {locations.map((loc) => (
              <option key={loc.location_id} value={loc.location_id}>{loc.location_name}</option>
            ))}
          </SelectField>
          <SelectField
            className="h-9 w-[160px] rounded-md border bg-white px-3 text-sm"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">All status</option>
            <option value="low">Low stock</option>
            <option value="reserved">Reserved</option>
            <option value="available">Healthy</option>
          </SelectField>
        </>
      }
      columns={[
        { header: 'Product', cell: (item) => (<><span className="font-medium">{item.product.product_name}</span> <span className="ml-1 text-xs text-gray-500">{item.product.barcode || item.product.sku || 'No barcode'}</span></>) },
        { header: 'Location', cell: (item) => (<>{item.location.location_name} <span className="ml-1 text-xs text-gray-500">{item.location.location_type}</span></>) },
        { header: 'On Hand', className: 'text-right font-semibold tabular-nums', cell: (item) => item.quantity },
        {
          header: 'Reserved', className: 'text-right tabular-nums',
          cell: (item) => item.reserved_quantity > 0 ? <span className="font-medium text-amber-700">{item.reserved_quantity}</span> : <span className="text-gray-400">0</span>,
        },
        { header: 'Available', className: 'text-right font-semibold tabular-nums', cell: (item) => item.available_quantity },
        {
          header: 'Status', wrap: true,
          cell: (item) => item.is_low_stock ? (
            <Badge variant="destructive" className="gap-1"><AlertTriangle className="h-3 w-3" />Low</Badge>
          ) : item.reserved_quantity > 0 ? (
            <Badge variant="warning">Reserved</Badge>
          ) : (
            <Badge variant="success">Healthy</Badge>
          ),
        },
        { header: 'Batch / Expiry', cell: (item) => (<>{item.batch_number || '-'} <span className="ml-1 text-xs text-gray-500">{formatDate(item.expiry_date)}</span></>) },
        { header: 'Updated', className: 'whitespace-nowrap text-gray-500', cell: (item) => formatDate(item.updated_at) },
        {
          header: 'Actions', className: 'text-right', actions: true, wrap: true,
          cell: (item) => (
            <div className="flex justify-end gap-1">
              <Button size="sm" variant="ghost" aria-label="Add stock" onClick={() => openAdjustModal(item, 'add')}><Plus className="h-4 w-4" /></Button>
              <Button size="sm" variant="ghost" aria-label="Remove stock" onClick={() => openAdjustModal(item, 'subtract')}><Minus className="h-4 w-4" /></Button>
            </div>
          ),
        },
      ]}
      rows={visibleInventory}
      rowKey={(item) => item.inventory_id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Could not load inventory. Try again."
      emptyTitle="No inventory records"
      filtered={hasFilters}
      onClearFilters={clearFilters}
      paging={{ page, totalPages: pagination.totalPages || 1, total: pagination.total, setPage }}
      actions={{
        i: { run: (item) => openAdjustModal(item, 'add'), label: 'stock in' },
        o: { run: (item) => openAdjustModal(item, 'subtract'), label: 'stock out' },
      }}
      global={{
        a: { run: () => openAdjustModal(null, 'add'), label: 'adjust stock' },
        t: { run: () => navigate('/inventory/transfers'), label: 'transfers' },
        u: { run: () => setActiveTab('inuse'), label: 'in use tab' },
      }}
      noun="records"
    >
      {modals}
    </DataList>
  )
}

export default InventoryPage

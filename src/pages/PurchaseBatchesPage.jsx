import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Plus, Eye, Clock, PackageCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { useFitRows } from '@/hooks/useFitRows'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Badge } from '@/components/ui/badge'
import { formatCurrency, formatDateTime } from '@/lib/utils'
import { purchaseBatchService } from '@/services/purchaseBatch.service'
import { supplierService } from '@/services/supplier.service'
import { branchService } from '@/services/branch.service'
import Can from '@/components/auth/Can'
import { useCan } from '@/lib/permissions'

export default function PurchaseBatchesPage() {
  const navigate = useNavigate()
  const can = useCan()
  const canManage = can('purchases.manage')
  const fit = useFitRows()
  const { pageSize } = fit

  const [page, setPage] = useState(1)
  const [selectedSupplier, setSelectedSupplier] = useState('')
  const [selectedBranch, setSelectedBranch] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')

  const { data: suppliersData } = useQuery({
    queryKey: ['suppliers'],
    queryFn: () => supplierService.getSuppliers({ limit: 100 }),
  })
  const suppliers = suppliersData?.data || []

  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches({ is_active: 'true' }),
  })
  const branches = branchesData?.data || []

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['purchase-batches', { page, limit: pageSize, selectedSupplier, selectedBranch, startDate, endDate }],
    queryFn: () =>
      purchaseBatchService.getBatches({
        page,
        limit: pageSize,
        supplier_id: selectedSupplier || undefined,
        branch_id: selectedBranch || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      }),
    enabled: pageSize != null,
    placeholderData: (prev) => prev,
  })
  const batches = data?.data || []
  const pagination = data?.pagination || {}

  const summary = useMemo(() => {
    return batches.reduce(
      (acc, b) => {
        acc.totalAmount += b.total_amount || 0
        acc.pendingAmount += b.pending_amount || 0
        if (!b.stock_received) acc.stockPending += 1
        return acc
      },
      { totalAmount: 0, pendingAmount: 0, stockPending: 0 }
    )
  }, [batches])

  const hasFilters = !!(startDate || endDate || selectedSupplier || selectedBranch)

  const clearFilters = () => {
    setStartDate('')
    setEndDate('')
    setSelectedSupplier('')
    setSelectedBranch('')
    setPage(1)
  }

  useEffect(() => { setPage(1) }, [pageSize])
  const openBatch = (b) => navigate(`/purchase-batches/${b.batch_id}`)
  const addNew = () => navigate('/purchase-batches/new')

  return (
    <DataList
      fit={fit}
      title="Purchase Batches"
      subtitle="Record supplier purchases, receive stock into inventory, and track payments."
      headerActions={
        <Can permission="purchases.manage">
          <Button size="sm" onClick={addNew}>
            <Plus className="mr-1.5 h-4 w-4" />New Purchase<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
          </Button>
        </Can>
      }
      summary={
        <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span><b className="tabular-nums">{batches.length}</b> <span className="text-muted-foreground">on this page</span></span>
          <span><b className={`tabular-nums ${summary.stockPending > 0 ? 'text-amber-700' : ''}`}>{summary.stockPending}</b> <span className="text-muted-foreground">stock not received</span></span>
          <span><b className="tabular-nums text-red-600">{formatCurrency(summary.pendingAmount)}</b> <span className="text-muted-foreground">pending payments (page)</span></span>
          <span><b className="tabular-nums">{formatCurrency(summary.totalAmount)}</b> <span className="text-muted-foreground">page total</span></span>
        </span>
      }
      filters={
        <>
          <SearchableSelect
            options={[
              { value: 'all', label: 'All suppliers' },
              ...suppliers.map((s) => ({ value: s.supplier_id, label: s.name })),
            ]}
            value={selectedSupplier || 'all'}
            onChange={(val) => { setSelectedSupplier(val === 'all' ? '' : val); setPage(1) }}
            placeholder="All suppliers"
            triggerClassName="w-[190px] h-9"
          />
          <SearchableSelect
            options={[
              { value: 'all', label: 'All branches' },
              ...branches.map((b) => ({ value: b.branch_id, label: `${b.name}${b.is_warehouse ? ' (warehouse)' : ''}` })),
            ]}
            value={selectedBranch || 'all'}
            onChange={(val) => { setSelectedBranch(val === 'all' ? '' : val); setPage(1) }}
            placeholder="All branches"
            triggerClassName="w-[190px] h-9"
          />
          <label className="flex items-center gap-1.5 text-xs text-gray-500">
            From
            <Input type="date" aria-label="From date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1) }} className="h-9 w-[150px]" />
          </label>
          <label className="flex items-center gap-1.5 text-xs text-gray-500">
            To
            <Input type="date" aria-label="To date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1) }} className="h-9 w-[150px]" />
          </label>
          {hasFilters && <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>}
        </>
      }
      columns={[
        { header: 'Date', className: 'whitespace-nowrap', cell: (b) => formatDateTime(b.purchase_date) },
        { header: 'Branch', className: 'max-w-[140px]', cell: (b) => b.branch_name || '—' },
        { header: 'Supplier', className: 'font-medium max-w-[160px]', cell: (b) => b.supplier?.name || '—' },
        {
          header: 'Stock', wrap: true,
          cell: (b) => b.stock_received ? (
            <Badge className="bg-green-100 text-green-800 hover:bg-green-100 border-0"><PackageCheck className="mr-1 h-3 w-3" />Received</Badge>
          ) : (
            <Badge variant="outline" className="border-amber-300 bg-amber-50 text-amber-800"><Clock className="mr-1 h-3 w-3" />Awaiting</Badge>
          ),
        },
        { header: 'Total', className: 'text-right whitespace-nowrap tabular-nums', cell: (b) => formatCurrency(b.total_amount) },
        { header: 'Paid', className: 'text-right whitespace-nowrap tabular-nums text-green-700', cell: (b) => formatCurrency(b.paid_amount) },
        {
          header: 'Pending', className: 'text-right whitespace-nowrap tabular-nums',
          cell: (b) => b.pending_amount > 0 ? (
            <span className="font-semibold text-red-600">{formatCurrency(b.pending_amount)}</span>
          ) : (
            <Badge variant="secondary" className="font-normal">Paid</Badge>
          ),
        },
        {
          header: '', className: 'w-[52px]', actions: true, wrap: true,
          cell: (b) => (
            <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="View purchase" onClick={() => openBatch(b)}>
              <Eye className="h-4 w-4" />
            </Button>
          ),
        },
      ]}
      rows={batches}
      rowKey={(b) => b.batch_id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Could not load purchase batches. Try again."
      emptyTitle="No purchase batches found"
      emptyHint={canManage ? 'Press a to create your first purchase and receive stock from a supplier.' : undefined}
      filtered={hasFilters}
      onClearFilters={clearFilters}
      paging={{ page, totalPages: pagination.total_pages || 1, total: pagination.total, setPage }}
      onOpen={openBatch}
      actions={{ v: { run: openBatch, label: 'view' } }}
      global={canManage ? { a: { run: addNew, label: 'new purchase' }, n: { run: addNew } } : {}}
      noun="purchases"
    />
  )
}

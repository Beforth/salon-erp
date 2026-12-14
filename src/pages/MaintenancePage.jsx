import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import { toast } from 'sonner'
import { Plus, Pencil, Trash2, Filter } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { useFitRows } from '@/hooks/useFitRows'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { formatCurrency, formatDate } from '@/lib/utils'
import { maintenanceService } from '@/services/maintenance.service'
import { branchService } from '@/services/branch.service'
import MaintenanceModal from '@/components/modals/MaintenanceModal'
import { confirmAction } from '@/lib/dialogs'
import { useCan } from '@/lib/permissions'

const STATUS_OPTIONS = [
  { value: 'sent', label: 'Sent' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'ready', label: 'Ready' },
  { value: 'returned', label: 'Returned' },
  { value: 'cancelled', label: 'Cancelled' },
]

const STATUS_BADGE = {
  sent: 'warning',
  in_progress: 'default',
  ready: 'success',
  returned: 'secondary',
  cancelled: 'destructive',
}

const STATUS_LABEL = {
  sent: 'Sent',
  in_progress: 'In Progress',
  ready: 'Ready',
  returned: 'Returned',
  cancelled: 'Cancelled',
}

const ITEM_TYPE_LABEL = {
  machine: 'Machine',
  equipment: 'Equipment',
  furniture: 'Furniture',
  other: 'Other',
}

export default function MaintenancePage() {
  const { user } = useSelector((state) => state.auth)
  const queryClient = useQueryClient()

  const isOwner = user?.role === 'owner' || user?.role === 'developer'
  const can = useCan()
  const canManage = can('maintenance.manage')
  const canDelete = can('maintenance.delete')

  const [modalOpen, setModalOpen] = useState(false)
  const [editRecord, setEditRecord] = useState(null)
  const [filterBranch, setFilterBranch] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [page, setPage] = useState(1)
  const [showFilters, setShowFilters] = useState(false)
  const fit = useFitRows()
  const { pageSize } = fit
  useEffect(() => { setPage(1) }, [pageSize])

  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches(),
  })
  const branches = branchesData?.data || []

  const queryParams = {
    page,
    page_size: pageSize,
    ...(filterBranch ? { branch_id: filterBranch } : {}),
    ...(filterStatus ? { status: filterStatus } : {}),
    ...(startDate ? { start_date: startDate } : {}),
    ...(endDate ? { end_date: endDate } : {}),
  }

  const { data: recordsData, isLoading, isFetching, error } = useQuery({
    queryKey: ['maintenance-records', queryParams],
    queryFn: () => maintenanceService.getRecords(queryParams),
    enabled: pageSize != null,
    placeholderData: (prev) => prev,
  })
  const records = recordsData?.data || []
  const pagination = recordsData?.pagination || {}
  const hasActiveFilters = !!(filterBranch || filterStatus || startDate || endDate)
  const clearFilters = () => { setFilterBranch(''); setFilterStatus(''); setStartDate(''); setEndDate(''); setPage(1) }

  const deleteMutation = useMutation({
    mutationFn: (id) => maintenanceService.deleteRecord(id),
    onSuccess: () => {
      toast.success('Record deleted')
      queryClient.invalidateQueries({ queryKey: ['maintenance-records'] })
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || 'Failed to delete'),
  })

  const handleDelete = async (record) => {
    if (await confirmAction(`Delete maintenance record for "${record.item_name}"?`)) {
      deleteMutation.mutate(record.id)
    }
  }

  const openAdd = () => { setEditRecord(null); setModalOpen(true) }
  const openEdit = (r) => { setEditRecord(r); setModalOpen(true) }
  const showActions = canManage || canDelete

  const filterControls = (
    <>
      <Button size="sm" variant={showFilters ? 'default' : 'outline'} onClick={() => setShowFilters(!showFilters)}>
        <Filter className="mr-1.5 h-4 w-4" />Filters
        {hasActiveFilters && <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-400" />}
      </Button>
      {showFilters && (
        <div className="flex w-full flex-wrap items-end gap-3 border-t pt-2">
          {isOwner && (
            <div>
              <Label className="mb-1 block text-xs text-gray-500">Branch</Label>
              <SearchableSelect
                options={[{ value: 'all', label: 'All Branches' }, ...branches.map(b => ({ value: b.branch_id, label: b.name }))]}
                value={filterBranch}
                onChange={(val) => { setFilterBranch(val === 'all' ? '' : val); setPage(1) }}
                placeholder="All branches"
              />
            </div>
          )}
          <div>
            <Label className="mb-1 block text-xs text-gray-500">Status</Label>
            <SearchableSelect
              options={[{ value: 'all', label: 'All Statuses' }, ...STATUS_OPTIONS]}
              value={filterStatus}
              onChange={(val) => { setFilterStatus(val === 'all' ? '' : val); setPage(1) }}
              placeholder="All statuses"
            />
          </div>
          <div>
            <Label className="mb-1 block text-xs text-gray-500">Start date</Label>
            <Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1) }} className="h-9 w-[150px]" />
          </div>
          <div>
            <Label className="mb-1 block text-xs text-gray-500">End date</Label>
            <Input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1) }} className="h-9 w-[150px]" />
          </div>
          {hasActiveFilters && <Button variant="ghost" size="sm" onClick={clearFilters}>Clear</Button>}
        </div>
      )}
    </>
  )

  return (
    <DataList
      fit={fit}
      title="Maintenance Tracker"
      subtitle="Track salon equipment, chairs, and machines sent for servicing or repair."
      headerActions={canManage ? (
        <Button size="sm" onClick={openAdd}>
          <Plus className="mr-1.5 h-4 w-4" />Add record<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
        </Button>
      ) : null}
      filters={filterControls}
      columns={[
        { header: 'Item', className: 'font-bold', cell: (r) => r.item_name },
        { header: 'Type', className: 'text-xs text-slate-600', cell: (r) => ITEM_TYPE_LABEL[r.item_type] || r.item_type },
        { header: 'Vendor', cell: (r) => (<>{r.vendor_name}{r.vendor_phone && <span className="ml-2 text-xs text-slate-500">{r.vendor_phone}</span>}</>) },
        { header: 'Sent', className: 'whitespace-nowrap text-xs text-slate-600', cell: (r) => formatDate(r.sent_date) },
        { header: 'Expected return', className: 'whitespace-nowrap text-xs text-slate-600', cell: (r) => formatDate(r.expected_return_date) },
        {
          header: 'Status', wrap: true,
          cell: (r) => (<Badge variant={STATUS_BADGE[r.status] || 'secondary'} className="capitalize text-xs font-semibold">{STATUS_LABEL[r.status] || r.status}</Badge>),
        },
        { header: 'Est. cost', className: 'text-right font-bold tabular-nums', cell: (r) => (r.estimated_cost != null ? formatCurrency(r.estimated_cost) : '—') },
        ...(showActions ? [{
          header: '', className: 'w-[90px]', actions: true, wrap: true,
          cell: (r) => (
            <div className="flex items-center justify-end gap-1">
              <Button size="sm" variant="ghost" aria-label={`Edit ${r.item_name}`} className="h-8 w-8 p-0" onClick={() => openEdit(r)}><Pencil className="h-3.5 w-3.5" /></Button>
              {canDelete && (
                <Button size="sm" variant="ghost" aria-label={`Delete ${r.item_name}`} className="h-8 w-8 p-0 text-rose-600 hover:text-rose-700" onClick={() => handleDelete(r)}><Trash2 className="h-3.5 w-3.5" /></Button>
              )}
            </div>
          ),
        }] : []),
      ]}
      rows={records}
      rowKey={(r) => r.id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Could not load maintenance records. Try again."
      emptyTitle="No maintenance records found"
      emptyHint="Add a record to start tracking items sent for repair"
      filtered={hasActiveFilters}
      onClearFilters={clearFilters}
      paging={{ page, totalPages: pagination.total_pages || 1, total: pagination.total, setPage }}
      onOpen={showActions ? openEdit : undefined}
      actions={{
        ...(showActions ? { e: { run: openEdit, label: 'edit' } } : {}),
        ...(canDelete ? { x: { run: handleDelete, label: 'delete' } } : {}),
      }}
      global={canManage ? { a: { run: openAdd, label: 'add record' } } : {}}
      noun="records"
    >
      <MaintenanceModal
        open={modalOpen}
        onOpenChange={(open) => { setModalOpen(open); if (!open) setEditRecord(null) }}
        editRecord={editRecord}
      />
    </DataList>
  )
}

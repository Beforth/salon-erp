import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import { toast } from 'sonner'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { useFitRows } from '@/hooks/useFitRows'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { formatCurrency, formatDate } from '@/lib/utils'
import { counterWithdrawalService } from '@/services/savingsPot.service'
import { branchService } from '@/services/branch.service'
import CounterWithdrawalModal from '@/components/modals/CounterWithdrawalModal'
import { BranchColorDot } from '@/components/ui/branch-color-dot'
import { confirmAction } from '@/lib/dialogs'

export default function CounterWithdrawalsPage() {
  const { user } = useSelector((state) => state.auth)
  const queryClient = useQueryClient()

  const [page, setPage] = useState(1)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [selectedBranch, setSelectedBranch] = useState(user?.branchId || '')
  const [modalOpen, setModalOpen] = useState(false)
  const [editItem, setEditItem] = useState(null)
  const fit = useFitRows()
  const { pageSize } = fit
  useEffect(() => { setPage(1) }, [pageSize])

  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches(),
  })
  const branches = branchesData?.data || []

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['counter-withdrawals', { page, selectedBranch, startDate, endDate, limit: pageSize }],
    queryFn: () => counterWithdrawalService.getAll({
      page,
      limit: pageSize,
      branch_id: selectedBranch || undefined,
      start_date: startDate || undefined,
      end_date: endDate || undefined,
    }),
    enabled: pageSize != null,
    placeholderData: (prev) => prev,
  })
  const withdrawals = data?.data || []
  const summary = data?.meta?.summary || {}
  const pagination = data?.pagination || {}

  const deleteMutation = useMutation({
    mutationFn: (id) => counterWithdrawalService.delete(id),
    onSuccess: () => {
      toast.success('Withdrawal deleted')
      queryClient.invalidateQueries({ queryKey: ['counter-withdrawals'] })
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || 'Failed to delete'),
  })

  const handleDelete = async (item) => {
    if (await confirmAction('Delete this withdrawal?')) {
      deleteMutation.mutate(item.id)
    }
  }

  const openAdd = () => { setEditItem(null); setModalOpen(true) }
  const openEdit = (item) => { setEditItem(item); setModalOpen(true) }
  const clearDates = () => { setStartDate(''); setEndDate(''); setPage(1) }

  const filterControls = (
    <>
      <SearchableSelect
        options={[{ value: 'all', label: 'All Branches' }, ...branches.map(b => ({ value: b.branch_id, label: b.name }))]}
        value={selectedBranch}
        onChange={(val) => { setSelectedBranch(val === 'all' ? '' : val); setPage(1) }}
        placeholder="All branches"
        triggerClassName="w-[180px]"
      />
      <div className="flex items-center gap-2">
        <Label className="text-xs text-gray-500">From</Label>
        <Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1) }} className="h-9 w-[150px]" />
      </div>
      <div className="flex items-center gap-2">
        <Label className="text-xs text-gray-500">To</Label>
        <Input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1) }} className="h-9 w-[150px]" />
      </div>
      {(startDate || endDate) && (
        <Button variant="ghost" size="sm" className="h-9" onClick={clearDates}>Clear</Button>
      )}
    </>
  )

  return (
    <DataList
      fit={fit}
      title="Counter Withdrawals"
      subtitle="Track cash withdrawals from the counter."
      headerActions={
        <Button size="sm" onClick={openAdd}>
          <Plus className="mr-1.5 h-4 w-4" />Record withdrawal<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
        </Button>
      }
      summary={
        <p className="text-sm text-muted-foreground">Total <span className="font-semibold tabular-nums text-primary">{formatCurrency(summary.total_amount || 0)}</span></p>
      }
      filters={filterControls}
      columns={[
        { header: 'Date', className: 'whitespace-nowrap', cell: (w) => formatDate(w.withdraw_date) },
        { header: 'Person', className: 'font-medium', cell: (w) => w.person_name },
        { header: 'Reason', className: 'text-gray-500', cell: (w) => w.reason || '—' },
        { header: 'Branch', cell: (w) => (
          <span className="flex items-center gap-1.5"><BranchColorDot color={w.branch_color_code} />{w.branch_name}</span>
        ) },
        { header: 'Amount', className: 'text-right font-semibold tabular-nums', cell: (w) => formatCurrency(w.amount) },
        { header: '', className: 'w-[90px]', actions: true, wrap: true, cell: (w) => (
          <div className="flex gap-1">
            <Button size="sm" variant="ghost" aria-label="Edit withdrawal" onClick={() => openEdit(w)}><Pencil className="h-3.5 w-3.5" /></Button>
            <Button size="sm" variant="ghost" className="text-red-600" aria-label="Delete withdrawal" onClick={() => handleDelete(w)}><Trash2 className="h-3.5 w-3.5" /></Button>
          </div>
        ) },
      ]}
      rows={withdrawals}
      rowKey={(w) => w.id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Could not load withdrawals. Try again."
      emptyTitle="No withdrawals found"
      emptyHint="Press a to record one."
      filtered={!!(startDate || endDate)}
      onClearFilters={clearDates}
      paging={{ page, totalPages: pagination.total_pages || 1, total: pagination.total, setPage }}
      onOpen={openEdit}
      actions={{ e: { run: openEdit, label: 'edit' }, x: { run: handleDelete, label: 'delete' } }}
      global={{ a: { run: openAdd, label: 'record withdrawal' } }}
      noun="withdrawals"
    >
      <CounterWithdrawalModal
        open={modalOpen}
        onOpenChange={(open) => { setModalOpen(open); if (!open) setEditItem(null) }}
        editItem={editItem}
      />
    </DataList>
  )
}

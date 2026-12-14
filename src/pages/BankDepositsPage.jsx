import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import { cashService } from '@/services/cash.service'
import { branchService } from '@/services/branch.service'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { useFitRows } from '@/hooks/useFitRows'
import { formatDate, formatCurrency } from '@/lib/utils'
import { Pencil, Filter, X } from 'lucide-react'
import BankDepositEditModal from '@/components/modals/BankDepositEditModal'
import { SelectField } from '@/components/ui/select-field'

function BankDepositsPage() {
  const { user } = useSelector((state) => state.auth)
  const isOwner = user?.role === 'owner' || user?.role === 'developer'
  const isManager = user?.role === 'manager'
  const canFilterDates = isOwner || isManager

  const [page, setPage] = useState(1)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [branchFilter, setBranchFilter] = useState('')
  const [showFilters, setShowFilters] = useState(false)

  const fit = useFitRows()
  const { pageSize } = fit
  useEffect(() => { setPage(1) }, [pageSize])

  const [editModalOpen, setEditModalOpen] = useState(false)
  const [editingDeposit, setEditingDeposit] = useState(null)

  // Fetch branches (owner only)
  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches({ is_active: 'true' }),
    enabled: isOwner,
  })
  const branches = branchesData?.data || []

  // Build query params
  const queryParams = {
    page,
    limit: pageSize,
    start_date: startDate || undefined,
    end_date: endDate || undefined,
    branch_id: branchFilter || undefined,
  }

  // Fetch deposits
  const { data: depositsData, isLoading, isFetching, error } = useQuery({
    queryKey: ['bank-deposits', queryParams],
    queryFn: () => cashService.getDeposits(queryParams),
    enabled: pageSize != null,
    placeholderData: (prev) => prev,
  })

  const deposits = depositsData?.data || []
  const summary = depositsData?.summary || {}
  const pagination = depositsData?.pagination || { page: 1, total_pages: 1, total: 0 }

  const hasActiveFilters = startDate || endDate || branchFilter

  const clearFilters = () => {
    setStartDate('')
    setEndDate('')
    setBranchFilter('')
    setPage(1)
  }

  const handleEdit = (deposit) => {
    setEditingDeposit(deposit)
    setEditModalOpen(true)
  }

  const filterControls = canFilterDates && (
    <>
      <Button size="sm" variant={showFilters ? 'default' : 'outline'} onClick={() => setShowFilters(!showFilters)}>
        <Filter className="mr-1.5 h-4 w-4" />Filters
        {hasActiveFilters && <span className="ml-1.5 inline-block h-2 w-2 rounded-full bg-amber-400" />}
        <Kbd className={showFilters ? 'ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground' : 'ml-2'}>f</Kbd>
      </Button>
      {showFilters && (
        <>
          <div className="flex items-center gap-2">
            <Label className="text-xs text-gray-500">From</Label>
            <Input type="date" value={startDate} onChange={(e) => { setStartDate(e.target.value); setPage(1) }} className="h-9 w-[150px]" />
          </div>
          <div className="flex items-center gap-2">
            <Label className="text-xs text-gray-500">To</Label>
            <Input type="date" value={endDate} onChange={(e) => { setEndDate(e.target.value); setPage(1) }} className="h-9 w-[150px]" />
          </div>
          {isOwner && (
            <SelectField className="h-9 min-w-[150px] rounded-md border px-3 text-sm" value={branchFilter} onChange={(e) => { setBranchFilter(e.target.value); setPage(1) }}>
              <option value="">All Branches</option>
              {branches.map((b) => (
                <option key={b.branch_id} value={b.branch_id}>{b.name}</option>
              ))}
            </SelectField>
          )}
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters} className="h-9"><X className="mr-1 h-4 w-4" />Clear</Button>
          )}
        </>
      )}
    </>
  )

  const openIfEditable = (d) => { if (d.is_editable) handleEdit(d) }

  return (
    <DataList
      fit={fit}
      title="Bank Receipts"
      subtitle="View and manage bank deposit records."
      summary={summary.total_amount !== undefined && (
        <p className="text-sm text-muted-foreground">Total deposits <span className="font-semibold tabular-nums text-foreground">{formatCurrency(summary.total_amount)}</span></p>
      )}
      filters={filterControls || undefined}
      columns={[
        { header: 'Date', className: 'whitespace-nowrap', cell: (d) => formatDate(d.deposit_date) },
        { header: 'Bank', className: 'font-medium', cell: (d) => d.bank_name },
        { header: 'Account no.', className: 'font-mono text-xs', cell: (d) => d.account_number || '—' },
        { header: 'Reference', className: 'text-gray-500', cell: (d) => d.reference_number || '—' },
        { header: 'Amount', className: 'text-right font-bold tabular-nums', cell: (d) => formatCurrency(d.amount) },
        { header: 'Notes', className: 'text-gray-500', cell: (d) => d.notes || '—' },
        { header: '', className: 'w-[60px]', actions: true, wrap: true, cell: (d) => d.is_editable && (
          <Button size="sm" variant="ghost" aria-label="Edit deposit" onClick={() => handleEdit(d)}><Pencil className="h-4 w-4" /></Button>
        ) },
      ]}
      rows={deposits}
      rowKey={(d) => d.id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Error loading deposits. Please try again."
      emptyTitle="No bank deposits found"
      filtered={!!hasActiveFilters}
      onClearFilters={clearFilters}
      paging={{ page, totalPages: pagination.total_pages || 1, total: pagination.total, setPage }}
      onOpen={openIfEditable}
      actions={{ e: { run: handleEdit, label: 'edit', when: (d) => d.is_editable } }}
      global={canFilterDates ? { f: { run: () => setShowFilters((v) => !v), label: 'filters' } } : {}}
      noun="deposits"
    >
      <BankDepositEditModal
        open={editModalOpen}
        onOpenChange={(open) => {
          setEditModalOpen(open)
          if (!open) setEditingDeposit(null)
        }}
        deposit={editingDeposit}
      />
    </DataList>
  )
}

export default BankDepositsPage

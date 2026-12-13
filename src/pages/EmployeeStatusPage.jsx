import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import { billService } from '@/services/bill.service'
import { branchService } from '@/services/branch.service'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { usePaged } from '@/components/ui/pager'
import { useFitRows } from '@/hooks/useFitRows'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'

const STATUS_CONFIG = {
  pending:     { label: 'Started',   className: 'bg-indigo-600 text-white border-indigo-600' },
  in_progress: { label: 'Started',   className: 'bg-indigo-600 text-white border-indigo-600' },
  completed:   { label: 'Completed', className: 'bg-green-600 text-white border-green-600' },
}

function StatusBadge({ status, onClick, loading }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.pending
  const canComplete = status === 'pending' || status === 'in_progress'

  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors
        ${cfg.className}
        ${canComplete ? 'cursor-pointer hover:opacity-80 active:scale-95' : 'cursor-default opacity-70'}
      `}
      onClick={canComplete && !loading ? onClick : undefined}
      title={canComplete ? 'Click to mark as completed' : ''}
    >
      {loading ? <Loader2 className="h-3 w-3 animate-spin" /> : cfg.label}
    </span>
  )
}

function EmployeeStatusPage() {
  const queryClient = useQueryClient()
  const { user } = useSelector((state) => state.auth)
  const isOwner = user?.role === 'owner' || user?.role === 'developer'
  const [selectedBranch, setSelectedBranch] = useState(user?.branchId || '')
  const [search, setSearch] = useState('')
  const [completingItemId, setCompletingItemId] = useState(null)

  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches({ is_active: 'true' }),
    enabled: isOwner,
  })
  const branches = branchesData?.data || []

  // Owners start on their first branch instead of an empty page asking them to pick one.
  useEffect(() => {
    if (isOwner && !selectedBranch && branches.length > 0) setSelectedBranch(branches[0].branch_id)
  }, [isOwner, selectedBranch, branches])

  // Only query when a branch is explicitly selected or user has a fixed branch
  const effectiveBranchId = selectedBranch || user?.branchId || ''
  const { data: statusData, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['employee-status', effectiveBranchId],
    queryFn: () => billService.getEmployeeStatus({ branch_id: effectiveBranchId }),
    enabled: !!effectiveBranchId,
    refetchInterval: 20000,
  })

  const employees = statusData?.data || []

  const filteredEmployees = employees
    .map((emp) => ({
      ...emp,
      assignments: emp.assignments.filter((a) => {
        if (a.status === 'completed') return false
        if (!search) return true
        const q = search.toLowerCase()
        return (
          emp.employee_name?.toLowerCase().includes(q) ||
          a.customer_name?.toLowerCase().includes(q) ||
          a.service_name?.toLowerCase().includes(q) ||
          a.bill_number?.toLowerCase().includes(q)
        )
      }),
    }))
    .filter((emp) => emp.assignments.length > 0)

  const completeItemMutation = useMutation({
    mutationFn: ({ billId, itemId, employeeIds }) =>
      billService.completeBillItem(billId, itemId, { employee_ids: employeeIds }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['employee-status', effectiveBranchId] })
      queryClient.invalidateQueries({ queryKey: ['rotation-queue'] })
      queryClient.invalidateQueries({ queryKey: ['bills'] })
      setCompletingItemId(null)
      if (data?.data?.bill_completed) {
        toast.success(`Bill ${data.data.bill_number || ''} completed`)
      } else {
        toast.success('Service marked as completed')
      }
    },
    onError: (err) => {
      setCompletingItemId(null)
      toast.error(err.response?.data?.error?.message || 'Failed to complete service')
    },
  })

  const handleComplete = (assignment, employeeId) => {
    if (completingItemId) return
    setCompletingItemId(assignment.item_id)
    completeItemMutation.mutate({
      billId: assignment.bill_id,
      itemId: assignment.item_id,
      employeeIds: [employeeId],
    })
  }

  const fit = useFitRows()
  // One line per assignment (flattened across employees); the API returns the whole day, so page it on screen.
  const rows = filteredEmployees.flatMap((emp) => emp.assignments.map((a) => ({ emp, a })))
  const paged = usePaged(rows, fit.pageSize ?? 20)

  return (
    <DataList
      fit={fit}
      title="Employee Status"
      subtitle="Today's service assignments. Click Started (or press c) to mark complete."
      headerActions={
        <>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            Refresh<Kbd className="ml-2">r</Kbd>
          </Button>
          {isOwner && branches.length > 0 && (
            <SearchableSelect
              options={branches.map((b) => ({ value: b.branch_id, label: b.name }))}
              value={selectedBranch}
              onChange={setSelectedBranch}
              placeholder="Select branch"
              triggerClassName="w-52"
            />
          )}
        </>
      }
      search={{ value: search, onChange: setSearch, placeholder: 'Search by employee, customer, service or bill...' }}
      columns={[
        {
          header: 'Employee', className: 'font-medium',
          cell: ({ emp }) => (
            <span className="inline-flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                {emp.employee_name?.charAt(0)?.toUpperCase()}
              </span>
              {emp.employee_name}
            </span>
          ),
        },
        { header: 'Customer', cell: ({ a }) => a.customer_name },
        { header: 'Service', cell: ({ a }) => a.service_name },
        {
          header: 'Bill #', className: 'font-mono text-xs text-muted-foreground',
          cell: ({ a }) => (
            <>
              {a.bill_number}
              {a.bill_status && a.bill_status !== 'completed' && (
                <span className="ml-2 rounded-full bg-amber-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-amber-700" title="The bill is not paid yet; the service can still be completed">Unpaid</span>
              )}
            </>
          ),
        },
        {
          header: 'Status', className: 'w-32 text-center', wrap: true, actions: true,
          cell: ({ emp, a }) => (
            <StatusBadge status={a.status} loading={completingItemId === a.item_id} onClick={() => handleComplete(a, emp.employee_id)} />
          ),
        },
      ]}
      rows={paged.pageItems}
      rowKey={({ emp, a }) => `${emp.employee_id}-${a.item_id}`}
      isLoading={isLoading}
      isFetching={isFetching && !isLoading}
      emptyTitle="No services in progress or completed today"
      emptyHint="Services assigned to employees will appear here"
      filtered={!!search}
      onClearFilters={() => setSearch('')}
      paging={{ page: paged.page, totalPages: paged.totalPages, total: paged.total, setPage: paged.setPage }}
      actions={{
        c: { run: ({ emp, a }) => handleComplete(a, emp.employee_id), when: ({ a }) => a.status === 'pending' || a.status === 'in_progress', label: 'complete service' },
      }}
      global={{ r: { run: () => { if (!isFetching) refetch() }, label: 'refresh' } }}
      noun="services"
    />
  )
}

export default EmployeeStatusPage

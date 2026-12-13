import { useEffect, useRef } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useFilterParams, buildReturnTo } from '@/hooks/useFilterParams'
import { useSelector } from 'react-redux'
import { useNavigate, useLocation } from 'react-router-dom'
import { userService } from '@/services/user.service'
import { branchService } from '@/services/branch.service'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { useFitRows } from '@/hooks/useFitRows'
import { useDebounced } from '@/hooks/useDebounced'
import { BranchColorDot } from '@/components/ui/branch-color-dot'
import { formatDate } from '@/lib/utils'
import { Plus, Pencil, Trash2, UserCheck, UserX } from 'lucide-react'
import { toast } from 'sonner'
import { SelectField } from '@/components/ui/select-field'
import { confirmAction } from '@/lib/dialogs'
import { useCan } from '@/lib/permissions'

const roleColors = {
  owner: 'bg-purple-100 text-purple-700',
  developer: 'bg-blue-100 text-blue-700',
  manager: 'bg-green-100 text-green-700',
  cashier: 'bg-orange-100 text-orange-700',
  employee: 'bg-gray-100 text-gray-700',
}

const STAFF_FILTER_DEFAULTS = { search: '', role: '', branch: '', status: 'true', page: '' }

function StaffPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const { user } = useSelector((state) => state.auth)
  const isOwner = user?.role === 'owner' || user?.role === 'developer'
  const can = useCan()
  const canDeactivate = can('staff.deactivate')

  const location = useLocation()
  // Filters live in the URL so they survive going to the edit page and back.
  // Inactive staff stay hidden unless Status is switched to Inactive / All.
  const [filters, setFilters] = useFilterParams(STAFF_FILTER_DEFAULTS)
  const search = filters.search
  const selectedRole = filters.role
  const selectedBranch = filters.branch
  const activeFilter = filters.status
  const page = Number(filters.page) || 1
  const setPage = (v) => {
    const n = typeof v === 'function' ? v(page) : v
    setFilters({ page: n === 1 ? '' : String(n) })
  }

  const searchD = useDebounced(search.trim())
  const fit = useFitRows()
  const { pageSize } = fit
  // Back to page 1 when the page size changes (not on first measurement, so a page restored from the URL survives).
  const lastSize = useRef(null)
  useEffect(() => {
    if (pageSize != null && lastSize.current != null && lastSize.current !== pageSize) setFilters({ page: '' })
    if (pageSize != null) lastSize.current = pageSize
  }, [pageSize]) // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch users
  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['users', { page, search: searchD, role: selectedRole, branch_id: selectedBranch, is_active: activeFilter, limit: pageSize }],
    queryFn: () => userService.getUsers({
      page,
      limit: pageSize,
      search: searchD || undefined,
      role: selectedRole || undefined,
      branch_id: selectedBranch || undefined,
      is_active: activeFilter === 'all' ? undefined : activeFilter,
    }),
    enabled: pageSize != null,
    placeholderData: (prev) => prev,
  })

  // Fetch branches for filter
  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches({ is_active: 'true' }),
    enabled: isOwner,
  })

  const users = data?.data || []
  const pagination = data?.pagination || { page: 1, totalPages: 1, total: 0 }
  const totalPages = pagination.totalPages ?? pagination.total_pages ?? 1
  const branches = branchesData?.data || []

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: userService.deleteUser,
    onSuccess: () => {
      toast.success('User deactivated successfully')
      queryClient.invalidateQueries({ queryKey: ['users'] })
    },
    onError: (error) => {
      toast.error(error.response?.data?.error?.message || 'Failed to deactivate user')
    },
  })

  const handleAddUser = () => {
    navigate('/staff/new', { state: { returnTo: buildReturnTo(location) } })
  }

  const handleEditUser = (staffMember) => {
    navigate(`/staff/${staffMember.user_id}/edit`, { state: { returnTo: buildReturnTo(location) } })
  }

  const handleDeleteUser = async (userId) => {
    if (await confirmAction('Are you sure you want to deactivate this user?')) {
      deleteMutation.mutate(userId)
    }
  }
  const canDeleteRow = (staff) => canDeactivate && staff.user_id !== user?.id && (isOwner || !['owner', 'developer'].includes(staff.role))
  const hasFilters = !!(searchD || selectedRole || selectedBranch || activeFilter !== STAFF_FILTER_DEFAULTS.status)

  const selectCls = 'h-9 shrink-0 rounded-md border bg-background px-2 text-sm' // same compact selects as the Billing filter bar
  return (
    <DataList
      fit={fit}
      title="Staff Management"
      subtitle="Manage employees, managers and staff."
      headerActions={
        <Button size="sm" onClick={handleAddUser}>
          <Plus className="mr-1.5 h-4 w-4" />Add staff member<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
        </Button>
      }
      search={{ value: search, onChange: (v) => setFilters({ search: v, page: '' }), placeholder: 'Search by name, employee ID, phone...' }}
      filters={
        <>
          <SelectField aria-label="Role" className={`${selectCls} w-36`} value={selectedRole} onChange={(e) => setFilters({ role: e.target.value, page: '' })}>
            <option value="">All Roles</option>
            <option value="manager">Manager</option>
            <option value="cashier">Cashier</option>
            <option value="employee">Employee</option>
            {isOwner && <option value="owner">Owner</option>}
          </SelectField>
          {isOwner && (
            <SelectField aria-label="Branch" className={`${selectCls} w-52`} value={selectedBranch} onChange={(e) => setFilters({ branch: e.target.value, page: '' })}>
              <option value="">All Branches</option>
              {branches.map((branch) => (<option key={branch.branch_id} value={branch.branch_id}>{branch.name}</option>))}
            </SelectField>
          )}
          <SelectField aria-label="Status" className={`${selectCls} w-36`} value={activeFilter} onChange={(e) => setFilters({ status: e.target.value, page: '' })}>
            <option value="true">Active</option>
            <option value="false">Inactive</option>
            <option value="all">All Status</option>
          </SelectField>
        </>
      }
      columns={[
        {
          header: 'Name',
          cell: (s) => (<><span className="font-medium">{s.full_name}</span> <span className="text-xs text-gray-500">@{s.username}</span></>),
        },
        { header: 'Biometric ID', className: 'font-mono text-gray-600', cell: (s) => s.employee_details?.biometric_id || '—' },
        {
          header: 'Contact',
          cell: (s) => (<>{s.email}{s.phone && <span className="ml-2 text-xs text-gray-500">{s.phone}</span>}</>),
        },
        {
          header: 'Role', wrap: true,
          cell: (s) => <Badge className={roleColors[s.role] || 'bg-gray-100'}>{s.role}</Badge>,
        },
        {
          header: 'Branch',
          cell: (s) => {
            const extra = s.additional_branches || []
            return (
              <span className="inline-flex items-center gap-1.5">
                <BranchColorDot color={s.branch?.color_code} />
                {s.branch?.name || <span className="text-gray-400">All Branches</span>}
                {extra.length > 0 && <span className="text-xs text-muted-foreground">+ {extra.map((b) => b.name).join(', ')}</span>}
              </span>
            )
          },
        },
        {
          header: 'Joined', className: 'whitespace-nowrap text-gray-500',
          cell: (s) => (s.employee_details?.joining_date ? formatDate(s.employee_details.joining_date) : formatDate(s.created_at)),
        },
        {
          header: 'Work hrs / day', className: 'tabular-nums text-gray-600',
          cell: (s) => (s.employee_details?.default_working_hours != null ? `${Number(s.employee_details.default_working_hours)} h` : '—'),
        },
        {
          header: 'Status', wrap: true,
          cell: (s) => (s.is_active ? (
            <Badge variant="success" className="flex w-fit items-center gap-1"><UserCheck className="h-3 w-3" />Active</Badge>
          ) : (
            <Badge variant="secondary" className="flex w-fit items-center gap-1"><UserX className="h-3 w-3" />Inactive</Badge>
          )),
        },
        {
          header: 'Actions', className: 'text-right', actions: true, wrap: true,
          cell: (s) => (
            <div className="flex justify-end gap-1">
              <Button variant="ghost" size="sm" aria-label={`Edit ${s.full_name}`} onClick={() => handleEditUser(s)}><Pencil className="h-4 w-4" /></Button>
              {canDeleteRow(s) && (
                <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700" aria-label={`Deactivate ${s.full_name}`} onClick={() => handleDeleteUser(s.user_id)} disabled={deleteMutation.isPending}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}
            </div>
          ),
        },
      ]}
      rows={users}
      rowKey={(s) => s.user_id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Error loading staff. Please try again."
      emptyTitle="No staff members found."
      emptyHint="Press a to add the first staff member."
      filtered={hasFilters}
      onClearFilters={() => setFilters({ search: '', role: '', branch: '', status: STAFF_FILTER_DEFAULTS.status, page: '' })}
      paging={{ page, totalPages, total: pagination.total, setPage }}
      onOpen={handleEditUser}
      actions={{
        e: { run: handleEditUser, label: 'edit' },
        x: { run: (s) => { if (!deleteMutation.isPending) handleDeleteUser(s.user_id) }, when: canDeleteRow, label: 'deactivate' },
      }}
      global={{ a: { run: handleAddUser, label: 'add staff member' } }}
      noun="staff members"
    />
  )
}

export default StaffPage

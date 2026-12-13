import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { branchService } from '@/services/branch.service'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { usePaged } from '@/components/ui/pager'
import { useFitRows } from '@/hooks/useFitRows'
import { BranchColorDot } from '@/components/ui/branch-color-dot'
import { Building2, Plus, Pencil } from 'lucide-react'

const chip = 'inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium'

function BranchesPage() {
  const navigate = useNavigate()
  const fit = useFitRows()

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches(),
  })
  const branches = data?.data || []
  const paged = usePaged(branches, fit.pageSize ?? 20)

  const openEdit = (branch) => navigate(`/branches/${branch.branch_id}/edit`)
  const openAdd = () => navigate('/branches/new')

  return (
    <DataList
      fit={fit}
      title="Branches"
      subtitle="Manage your salon branches."
      headerActions={
        <Button size="sm" onClick={openAdd}>
          <Plus className="mr-1.5 h-4 w-4" />Add branch<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
        </Button>
      }
      columns={[
        {
          header: 'Branch', className: 'font-medium', wrap: true,
          cell: (b) => (
            <div className="flex items-center gap-2">
              <BranchColorDot color={b.color_code} className="h-3 w-3" />
              {!b.color_code && <Building2 className="h-4 w-4 text-gray-400" />}
              <span>{b.name}</span>
              {b.is_warehouse && <span className={`${chip} bg-violet-100 text-violet-800`}>Warehouse</span>}
              {!b.is_salon && b.is_warehouse && <span className={`${chip} bg-gray-100 text-gray-600`}>no salon</span>}
            </div>
          ),
        },
        { header: 'Code', wrap: true, cell: (b) => <Badge variant="outline">{b.code}</Badge> },
        {
          header: 'Location', className: 'text-gray-600',
          cell: (b) => (b.address || b.city
            ? [b.address, b.city && `${b.city}${b.state ? `, ${b.state}` : ''}${b.pincode ? ` - ${b.pincode}` : ''}`].filter(Boolean).join(' · ')
            : '-'),
        },
        { header: 'Contact', className: 'text-gray-600', cell: (b) => [b.phone, b.email].filter(Boolean).join(' · ') || '-' },
        { header: 'Status', wrap: true, cell: (b) => <Badge variant={b.is_active ? 'success' : 'secondary'}>{b.is_active ? 'Active' : 'Inactive'}</Badge> },
        {
          header: 'Actions', className: 'text-right', actions: true, wrap: true,
          cell: (b) => <Button variant="ghost" size="sm" aria-label={`Edit ${b.name}`} onClick={() => openEdit(b)}><Pencil className="h-4 w-4" /></Button>,
        },
      ]}
      rows={paged.pageItems}
      rowKey={(b) => b.branch_id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Could not load branches. Try again."
      emptyTitle="No branches yet"
      emptyHint="Press a to add your first branch."
      paging={{ page: paged.page, totalPages: paged.totalPages, total: paged.total, setPage: paged.setPage }}
      onOpen={openEdit}
      actions={{ e: { run: openEdit, label: 'edit' } }}
      global={{ a: { run: openAdd, label: 'add branch' } }}
      noun="branches"
    />
  )
}

export default BranchesPage

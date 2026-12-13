import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { usePaged } from '@/components/ui/pager'
import { useFitRows } from '@/hooks/useFitRows'
import { branchService } from '@/services/branch.service'
import BranchModal from '@/components/modals/BranchModal'

const chip = 'inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-medium'

export default function WarehousesPage() {
  const navigate = useNavigate()
  const [modalOpen, setModalOpen] = useState(false)
  const [editBranch, setEditBranch] = useState(null)
  const fit = useFitRows()

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['branches', { type: 'warehouse' }],
    queryFn: () => branchService.getBranches({ type: 'warehouse' }),
  })
  const warehouses = data?.data || []
  const paged = usePaged(warehouses, fit.pageSize ?? 20)

  const openEdit = (b) => { setEditBranch(b); setModalOpen(true) }
  const openAdd = () => navigate('/warehouses/new')

  return (
    <DataList
      fit={fit}
      title="Warehouses"
      subtitle="Warehouses receive purchases and transfer stock to salon branches. A branch that is both a warehouse and a salon appears here too."
      headerActions={
        <Button size="sm" onClick={openAdd}>
          <Plus className="mr-1.5 h-4 w-4" />Add warehouse<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
        </Button>
      }
      columns={[
        { header: 'Name', className: 'font-medium', cell: (b) => b.name },
        { header: 'Code', className: 'font-mono text-xs text-gray-600', cell: (b) => b.code },
        {
          header: 'Type', wrap: true,
          cell: (b) => (
            <div className="flex gap-1">
              <span className={`${chip} bg-violet-100 text-violet-800`}>Warehouse</span>
              {b.is_salon && <span className={`${chip} bg-blue-100 text-blue-800`}>+ Salon</span>}
            </div>
          ),
        },
        { header: 'Location', className: 'text-gray-600', cell: (b) => (b.city ? `${b.city}${b.state ? `, ${b.state}` : ''}` : '—') },
        {
          header: 'Status', className: 'text-center', wrap: true,
          cell: (b) => (
            <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ${b.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
              {b.is_active ? 'Active' : 'Inactive'}
            </span>
          ),
        },
        {
          header: '', className: 'w-[80px]', actions: true, wrap: true,
          cell: (b) => <Button size="sm" variant="ghost" onClick={() => openEdit(b)}>Edit</Button>,
        },
      ]}
      rows={paged.pageItems}
      rowKey={(b) => b.branch_id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Could not load warehouses. Try again."
      emptyTitle="No warehouses yet"
      emptyHint="Press a to create the first warehouse."
      paging={{ page: paged.page, totalPages: paged.totalPages, total: paged.total, setPage: paged.setPage }}
      onOpen={openEdit}
      actions={{ e: { run: openEdit, label: 'edit' } }}
      global={{ a: { run: openAdd, label: 'add warehouse' } }}
      noun="warehouses"
    >
      {editBranch && (
        <BranchModal
          open={modalOpen}
          onOpenChange={(open) => { setModalOpen(open); if (!open) setEditBranch(null) }}
          branch={editBranch}
        />
      )}
    </DataList>
  )
}

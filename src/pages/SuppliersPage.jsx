import { useEffect, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import { toast } from 'sonner'
import { Plus, Pencil, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { useFitRows } from '@/hooks/useFitRows'
import { useDebounced } from '@/hooks/useDebounced'
import { useCan } from '@/lib/permissions'
import { formatCurrency } from '@/lib/utils'
import { supplierService } from '@/services/supplier.service'
import SupplierModal from '@/components/modals/SupplierModal'
import { confirmAction } from '@/lib/dialogs'
import Can from '@/components/auth/Can'

export default function SuppliersPage() {
  const { user } = useSelector((state) => state.auth)
  const queryClient = useQueryClient()
  const can = useCan()
  const canManage = can('suppliers.manage')
  const canDelete = can('suppliers.delete')

  const [page, setPage] = useState(1)
  const [searchText, setSearchText] = useState('')
  const search = useDebounced(searchText.trim())
  const [modalOpen, setModalOpen] = useState(false)
  const [editSupplier, setEditSupplier] = useState(null)
  const fit = useFitRows()
  const { pageSize } = fit
  useEffect(() => { setPage(1) }, [search, pageSize])

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['suppliers', { page, search, branch: user?.branchId, limit: pageSize }],
    queryFn: () => supplierService.getSuppliers({
      page,
      limit: pageSize,
      search: search || undefined,
      branch_id: user?.branchId || undefined,
    }),
    enabled: pageSize != null,
    placeholderData: (prev) => prev,
  })
  const suppliers = data?.data || []
  const pagination = data?.pagination || {}

  const deleteMutation = useMutation({
    mutationFn: (id) => supplierService.deleteSupplier(id),
    onSuccess: () => {
      toast.success('Supplier deleted')
      queryClient.invalidateQueries({ queryKey: ['suppliers'] })
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || 'Failed'),
  })

  const openAdd = () => { setEditSupplier(null); setModalOpen(true) }
  const openEdit = (s) => { setEditSupplier(s); setModalOpen(true) }
  const askDelete = async (s) => {
    if (await confirmAction(`Delete "${s.name}"?`)) deleteMutation.mutate(s.supplier_id)
  }

  return (
    <DataList
      fit={fit}
      title="Suppliers"
      subtitle="Manage product suppliers."
      headerActions={
        <Can permission="suppliers.manage">
          <Button size="sm" onClick={openAdd}>
            <Plus className="mr-1.5 h-4 w-4" />Add supplier<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
          </Button>
        </Can>
      }
      search={{ value: searchText, onChange: setSearchText, placeholder: 'Search suppliers...' }}
      columns={[
        { header: 'Name', className: 'font-medium', cell: (s) => s.name },
        { header: 'Phone', cell: (s) => s.phone || '—' },
        { header: 'Branch', cell: (s) => s.branch_name },
        { header: 'Pending', className: 'text-right tabular-nums', cell: (s) => (
          <span className={s.pending_amount > 0 ? 'font-semibold text-red-600' : ''}>{formatCurrency(s.pending_amount || 0)}</span>
        ) },
        { header: 'Batches', className: 'text-center tabular-nums', cell: (s) => s.batch_count || 0 },
        ...(canManage || canDelete ? [{
          header: '', className: 'w-[90px]', actions: true, wrap: true,
          cell: (s) => (
            <div className="flex gap-1">
              {canManage && <Button size="sm" variant="ghost" aria-label={`Edit ${s.name}`} onClick={() => openEdit(s)}><Pencil className="h-3.5 w-3.5" /></Button>}
              {canDelete && <Button size="sm" variant="ghost" className="text-red-600" aria-label={`Delete ${s.name}`} onClick={() => askDelete(s)}><Trash2 className="h-3.5 w-3.5" /></Button>}
            </div>
          ),
        }] : []),
      ]}
      rows={suppliers}
      rowKey={(s) => s.supplier_id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Could not load suppliers. Try again."
      emptyTitle="No suppliers yet"
      emptyHint={canManage ? 'Press a to add the first supplier.' : undefined}
      filtered={!!search}
      onClearFilters={() => setSearchText('')}
      paging={{ page, totalPages: pagination.total_pages || 1, total: pagination.total, setPage }}
      onOpen={canManage ? openEdit : undefined}
      actions={{
        ...(canManage ? { e: { run: openEdit, label: 'edit' } } : {}),
        ...(canDelete ? { x: { run: askDelete, label: 'delete' } } : {}),
      }}
      global={canManage ? { a: { run: openAdd, label: 'add supplier' } } : {}}
      noun="suppliers"
    >
      <SupplierModal
        open={modalOpen}
        onOpenChange={(open) => { setModalOpen(open); if (!open) setEditSupplier(null) }}
        editSupplier={editSupplier}
      />
    </DataList>
  )
}

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Plus, Pencil, Power } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { usePaged } from '@/components/ui/pager'
import { useFitRows } from '@/hooks/useFitRows'
import { useDebounced } from '@/hooks/useDebounced'
import { useCan } from '@/lib/permissions'
import { skuService } from '@/services/sku.service'
import SkuModal from '@/components/modals/SkuModal'
import { confirmAction } from '@/lib/dialogs'
import Can from '@/components/auth/Can'

export default function SkusPage() {
  const queryClient = useQueryClient()
  const can = useCan()
  const canManage = can('skus.manage')
  const [searchText, setSearchText] = useState('')
  const search = useDebounced(searchText.trim())
  const [modalOpen, setModalOpen] = useState(false)
  const [editSku, setEditSku] = useState(null)
  const fit = useFitRows()

  const { data, isLoading, isFetching, error } = useQuery({
    queryKey: ['skus', { q: search }],
    queryFn: () => skuService.getSkus({ q: search || undefined }),
    placeholderData: (prev) => prev,
  })
  const skus = data?.data || []
  const paged = usePaged(skus, fit.pageSize ?? 20) // the API returns every SKU; page them on screen

  const deactivateMutation = useMutation({
    mutationFn: (id) => skuService.deactivateSku(id),
    onSuccess: () => {
      toast.success('SKU deactivated')
      queryClient.invalidateQueries({ queryKey: ['skus'] })
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || 'Failed'),
  })
  const reactivateMutation = useMutation({
    mutationFn: (id) => skuService.updateSku(id, { is_active: true }),
    onSuccess: () => {
      toast.success('SKU reactivated')
      queryClient.invalidateQueries({ queryKey: ['skus'] })
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || 'Failed'),
  })

  const openAdd = () => { setEditSku(null); setModalOpen(true) }
  const openEdit = (s) => { setEditSku(s); setModalOpen(true) }
  const toggleActive = async (s) => {
    if (s.is_active) {
      if (await confirmAction(`Deactivate "${s.name}"?`)) deactivateMutation.mutate(s.id)
    } else {
      reactivateMutation.mutate(s.id)
    }
  }

  return (
    <DataList
      fit={fit}
      title="SKUs"
      subtitle={'An SKU groups product variants (e.g. "Loreal Shampoo": 100ml, 250ml, 500ml).'}
      headerActions={
        <Can permission="skus.manage">
          <Button size="sm" onClick={openAdd}>
            <Plus className="mr-1.5 h-4 w-4" />Add SKU<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
          </Button>
        </Can>
      }
      search={{ value: searchText, onChange: setSearchText, placeholder: 'Search by name, code or brand...' }}
      columns={[
        { header: 'Name', className: 'font-medium', cell: (s) => s.name },
        { header: 'Brand', className: 'text-gray-600', cell: (s) => s.brand || '—' },
        { header: 'Code', className: 'font-mono text-xs text-gray-500', cell: (s) => s.code },
        { header: 'Category', className: 'text-gray-600', cell: (s) => s.category?.name || '—' },
        { header: 'Variants', className: 'text-center tabular-nums', cell: (s) => s.product_count },
        {
          header: 'Status', className: 'text-center', wrap: true,
          cell: (s) => (
            <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ${s.is_active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
              {s.is_active ? 'Active' : 'Inactive'}
            </span>
          ),
        },
        {
          header: '', className: 'w-[100px]', actions: true, wrap: true,
          cell: (s) => (
            <div className="flex gap-1">
              {canManage && <Button size="sm" variant="ghost" aria-label={`Edit ${s.name}`} onClick={() => openEdit(s)}><Pencil className="h-3.5 w-3.5" /></Button>}
              <Button
                size="sm"
                variant="ghost"
                className={s.is_active ? 'text-red-600' : 'text-green-600'}
                aria-label={`${s.is_active ? 'Deactivate' : 'Reactivate'} ${s.name}`}
                onClick={() => toggleActive(s)}
                disabled={deactivateMutation.isPending || reactivateMutation.isPending}
              >
                <Power className="h-3.5 w-3.5" />
              </Button>
            </div>
          ),
        },
      ]}
      rows={paged.pageItems}
      rowKey={(s) => s.id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Could not load SKUs. Try again."
      emptyTitle="No SKUs yet"
      emptyHint="Add the first one to start grouping product variants."
      filtered={!!search}
      onClearFilters={() => setSearchText('')}
      paging={{ page: paged.page, totalPages: paged.totalPages, total: paged.total, setPage: paged.setPage }}
      onOpen={canManage ? openEdit : undefined}
      actions={{
        ...(canManage ? { e: { run: openEdit, label: 'edit' } } : {}),
        x: { run: toggleActive, label: 'activate / deactivate' },
      }}
      global={canManage ? { a: { run: openAdd, label: 'add SKU' } } : {}}
      noun="SKUs"
    >
      <SkuModal
        open={modalOpen}
        onOpenChange={(open) => { setModalOpen(open); if (!open) setEditSku(null) }}
        sku={editSku}
      />
    </DataList>
  )
}

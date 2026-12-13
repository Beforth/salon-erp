import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import { toast } from 'sonner'
import { Plus, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { usePaged } from '@/components/ui/pager'
import { useFitRows } from '@/hooks/useFitRows'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SearchableSelect } from '@/components/ui/searchable-select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { machineService } from '@/services/machine.service'
import { branchService } from '@/services/branch.service'
import { confirmAction } from '@/lib/dialogs'
import { useCan } from '@/lib/permissions'
import { upsertInLists, removeFromLists } from '@/lib/cacheSync'

export default function MachinesPage() {
  const { user } = useSelector((state) => state.auth)
  const queryClient = useQueryClient()
  const can = useCan()
  const canManage = can('machines.manage')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [filterBranch, setFilterBranch] = useState('all')
  const [form, setForm] = useState({ machine_no: '', branch_id: '', label: '', is_active: true })

  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches(),
  })
  const branches = branchesData?.data || []

  const fit = useFitRows()
  const { data: machinesData, isLoading, isFetching } = useQuery({
    queryKey: ['machines', filterBranch],
    queryFn: () => machineService.list(filterBranch !== 'all' ? { branch_id: filterBranch } : {}),
    placeholderData: (prev) => prev,
  })
  const machines = machinesData?.data || []

  const createMutation = useMutation({
    mutationFn: machineService.create,
    onSuccess: (res) => {
      toast.success('Machine registered')
      // One list per branch filter ('all' or a branch id): add the machine to the lists it belongs on.
      upsertInLists(queryClient, ['machines'], res.data, { addWhen: (k) => k[1] === 'all' || k[1] === res.data?.branch_id })
      closeModal()
    },
    onError: (e) => toast.error(e.response?.data?.error?.message || 'Failed to register'),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, data }) => machineService.update(id, data),
    onSuccess: (res) => {
      toast.success('Machine updated')
      upsertInLists(queryClient, ['machines'], res.data, { addWhen: (k) => k[1] === 'all' || k[1] === res.data?.branch_id, removeWhen: (k) => k[1] !== 'all' && k[1] !== res.data?.branch_id })
      closeModal()
    },
    onError: (e) => toast.error(e.response?.data?.error?.message || 'Failed to update'),
  })

  const deleteMutation = useMutation({
    mutationFn: machineService.remove,
    onSuccess: (_res, id) => {
      toast.success('Machine deleted')
      removeFromLists(queryClient, ['machines'], id)
    },
    onError: (e) => toast.error(e.response?.data?.error?.message || 'Failed to delete'),
  })

  const openCreate = () => {
    setEditing(null)
    setForm({ machine_no: '', branch_id: branches[0]?.branch_id || '', label: '', is_active: true })
    setModalOpen(true)
  }
  const openEdit = (m) => {
    setEditing(m)
    setForm({
      machine_no: m.machine_no,
      branch_id: m.branch_id,
      label: m.label || '',
      is_active: m.is_active,
    })
    setModalOpen(true)
  }
  const closeModal = () => {
    setModalOpen(false)
    setEditing(null)
  }

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!form.machine_no.trim()) return toast.error('Machine number required')
    if (!form.branch_id) return toast.error('Branch required')

    if (editing) {
      updateMutation.mutate({
        id: editing.id,
        data: { branch_id: form.branch_id, label: form.label || null, is_active: form.is_active },
      })
    } else {
      createMutation.mutate({
        machine_no: form.machine_no.trim(),
        branch_id: form.branch_id,
        label: form.label || null,
      })
    }
  }

  const handleDelete = async (m) => {
    if (!await confirmAction(`Delete machine ${m.machine_no}? Existing punches remain as orphans.`)) return
    deleteMutation.mutate(m.id)
  }

  const isBusy = createMutation.isPending || updateMutation.isPending

  const paged = usePaged(machines, fit.pageSize ?? 20) // the API returns every machine; page them on screen

  return (
    <DataList
      fit={fit}
      title="Punch Machines"
      subtitle="Register attendance machines. Each machine is tied to one branch; punches from it attribute to that branch."
      headerActions={canManage ? (
        <Button size="sm" onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" />Register machine<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
        </Button>
      ) : null}
      filters={(
        <div className="flex items-center gap-2">
          <Label className="text-xs font-medium text-gray-700">Branch</Label>
          <SearchableSelect
            options={[{ value: 'all', label: 'All branches' }, ...branches.map(b => ({ value: b.branch_id, label: b.name }))]}
            value={filterBranch}
            onChange={setFilterBranch}
          />
        </div>
      )}
      columns={[
        { header: 'Machine No', className: 'font-mono', cell: (m) => m.machine_no },
        { header: 'Branch', cell: (m) => m.branch?.name || '—' },
        { header: 'Label', className: 'text-muted-foreground', cell: (m) => m.label || '—' },
        {
          header: 'Status', wrap: true,
          cell: (m) => (<Badge variant={m.is_active ? 'success' : 'secondary'}>{m.is_active ? 'Active' : 'Inactive'}</Badge>),
        },
        ...(canManage ? [{
          header: '', className: 'w-[130px] text-right', actions: true, wrap: true,
          cell: (m) => (
            <>
              <Button variant="ghost" size="sm" onClick={() => openEdit(m)}>Edit</Button>
              <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive" onClick={() => handleDelete(m)} disabled={deleteMutation.isPending}>Delete</Button>
            </>
          ),
        }] : []),
      ]}
      rows={paged.pageItems}
      rowKey={(m) => m.id}
      isLoading={isLoading}
      isFetching={isFetching}
      emptyTitle="No machines registered yet."
      filtered={filterBranch !== 'all'}
      onClearFilters={() => setFilterBranch('all')}
      paging={{ page: paged.page, totalPages: paged.totalPages, total: paged.total, setPage: paged.setPage }}
      onOpen={canManage ? openEdit : undefined}
      actions={canManage ? {
        e: { run: openEdit, label: 'edit' },
        x: { run: handleDelete, label: 'delete' },
      } : {}}
      global={canManage ? { a: { run: openCreate, label: 'register machine' } } : {}}
      noun="machines"
    >
      <Dialog open={modalOpen} onOpenChange={(o) => !o && closeModal()}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit machine' : 'Register machine'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="machine_no">Machine Number *</Label>
              <Input
                id="machine_no"
                value={form.machine_no}
                onChange={(e) => setForm({ ...form, machine_no: e.target.value })}
                placeholder="M-001"
                disabled={!!editing}
              />
              {editing && (
                <p className="text-xs text-muted-foreground">Machine number cannot be changed after registration.</p>
              )}
            </div>

            <div className="space-y-2">
              <Label>Branch *</Label>
              <SearchableSelect
                options={branches.map(b => ({ value: b.branch_id, label: b.name }))}
                value={form.branch_id}
                onChange={(v) => setForm({ ...form, branch_id: v })}
                placeholder="Select branch"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="label">Label (optional)</Label>
              <Input
                id="label"
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="Reception bio-metric"
              />
            </div>

            {editing && (
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="is_active"
                  checked={form.is_active}
                  onChange={(e) => setForm({ ...form, is_active: e.target.checked })}
                  className="h-4 w-4 rounded border-gray-300"
                />
                <Label htmlFor="is_active" className="font-normal">
                  Machine is active
                </Label>
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeModal} disabled={isBusy}>
                Cancel
              </Button>
              <Button type="submit" disabled={isBusy}>
                {isBusy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                {editing ? 'Update' : 'Register'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </DataList>
  )
}

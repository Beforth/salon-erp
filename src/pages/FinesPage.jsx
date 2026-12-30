import { useEffect, useMemo, useState } from 'react'
import { useSelector } from 'react-redux'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronDown, Gavel, Loader2, Pencil, Plus, RotateCcw, Tags, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SearchableSelect } from '@/components/ui/searchable-select'
import ConfirmDialog from '@/components/modals/ConfirmDialog'
import { fineService } from '@/services/fine.service'
import { breakQueueService } from '@/services/breakQueue.service'
import { branchService } from '@/services/branch.service'
import { formatCurrency, formatDate } from '@/lib/utils'
import { isSuperRole, useCan } from '@/lib/permissions'
import { istTodayStr } from '@/components/reports/reportRange'

const errMsg = (err, fallback) => err?.response?.data?.error?.message || fallback

/** Add or edit a fine: which rule was broken, who broke it, how much to cut and on which day. */
function FineDialog({ open, onOpenChange, fine, types, branches, defaultBranchId, lockBranch }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({})
  const [picked, setPicked] = useState({}) // fines inside the type being given: { [item id]: amount }

  useEffect(() => {
    if (!open) return
    setPicked({})
    setForm(fine
      ? { fine_type_id: fine.fine_type_id, branch_id: fine.branch_id || defaultBranchId, employee_id: fine.employee_id, amount: String(fine.amount), fine_date: fine.fine_date, notes: fine.notes || '' }
      : { fine_type_id: '', branch_id: defaultBranchId, employee_id: '', amount: '', fine_date: istTodayStr(), notes: '' })
  }, [open, fine, defaultBranchId])

  const { data: employeesData, isLoading: loadingEmployees } = useQuery({
    queryKey: ['branch-employees', form.branch_id],
    queryFn: () => branchService.getBranchEmployees(form.branch_id),
    enabled: open && !!form.branch_id,
  })
  const employees = employeesData?.data || []
  // An edited fine may be for someone who has since left; keep them in the list so the form still shows them.
  const employeeOptions = useMemo(() => {
    const opts = employees.map((e) => ({ value: e.employee_id, label: e.employee_code ? `${e.full_name} (${e.employee_code})` : e.full_name }))
    if (fine && !opts.some((o) => o.value === fine.employee_id)) opts.push({ value: fine.employee_id, label: fine.employee_name })
    return opts
  }, [employees, fine])

  const typeOptions = types
    .filter((t) => t.is_active || t.id === fine?.fine_type_id)
    .map((t) => ({ value: t.id, label: t.default_amount ? `${t.name} · ${formatCurrency(t.default_amount)}` : t.name }))

  const save = useMutation({
    mutationFn: (body) => (fine ? fineService.updateFine(fine.id, body) : fineService.createFine(body)),
    onSuccess: () => {
      toast.success(fine ? 'Fine updated' : 'Fine added')
      queryClient.invalidateQueries({ queryKey: ['fines'] })
      onOpenChange(false)
    },
    onError: (err) => toast.error(errMsg(err, 'Could not save the fine')),
  })

  // A new fine of a type that holds several: tick the ones to give. An existing fine is edited on its own.
  const items = fine ? [] : types.find((t) => t.id === form.fine_type_id)?.items || []
  const lines = items.filter((i) => i.id in picked).map((i) => ({ name: i.name, amount: Number(picked[i.id]) }))
  const toggleItem = (item) => setPicked((p) => {
    const next = { ...p }
    if (item.id in next) delete next[item.id]
    else next[item.id] = item.amount != null ? String(item.amount) : ''
    return next
  })

  const pickType = (id) => {
    setPicked({})
    const t = types.find((x) => x.id === id)
    // The type's usual amount fills the box when it is empty or still holds the previous type's amount.
    setForm((f) => {
      const prev = types.find((x) => x.id === f.fine_type_id)
      const keep = f.amount && String(prev?.default_amount ?? '') !== f.amount
      return { ...f, fine_type_id: id, amount: keep ? f.amount : t?.default_amount != null ? String(t.default_amount) : f.amount }
    })
  }

  const submit = (e) => {
    e.preventDefault()
    if (!form.fine_type_id) return toast.error('Choose a fine type')
    if (!form.employee_id) return toast.error('Choose who is fined')
    const amount = Number(form.amount)
    if (items.length && !lines.length) return toast.error('Tick at least one fine')
    if (items.length ? lines.some((l) => !(l.amount > 0)) : !(amount > 0)) return toast.error('Enter an amount more than 0')
    if (!form.fine_date) return toast.error('Choose the date')
    save.mutate({ fine_type_id: form.fine_type_id, branch_id: form.branch_id || undefined, employee_id: form.employee_id, ...(items.length ? { items: lines } : { amount }), fine_date: form.fine_date, notes: form.notes || null })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{fine ? 'Edit fine' : 'Add fine'}</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label>Fine type</Label>
            <SearchableSelect options={typeOptions} value={form.fine_type_id} onChange={pickType} placeholder="Select fine type" />
            {types.length === 0 && <p className="text-xs text-amber-700">No fine types yet. Add them in the Fine types tab first.</p>}
          </div>
          {!lockBranch && (
            <div className="space-y-2">
              <Label>Branch</Label>
              <SearchableSelect
                options={branches.map((b) => ({ value: b.branch_id, label: b.name }))}
                value={form.branch_id}
                onChange={(v) => setForm((f) => ({ ...f, branch_id: v, employee_id: '' }))}
                placeholder="Select branch"
              />
            </div>
          )}
          <div className="space-y-2">
            <Label>Staff member</Label>
            {!form.branch_id ? (
              <p className="py-2 text-sm italic text-gray-400">Select a branch first.</p>
            ) : loadingEmployees ? (
              <div className="flex items-center gap-2 py-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Loading staff…</div>
            ) : (
              <SearchableSelect options={employeeOptions} value={form.employee_id} onChange={(v) => setForm((f) => ({ ...f, employee_id: v }))} placeholder="Select staff member" />
            )}
          </div>
          {items.length > 0 && (
            <div className="space-y-2">
              <Label>Fines to give</Label>
              <div className="divide-y rounded-md border">
                {items.map((item) => (
                  <div key={item.id} className="flex items-center gap-2 px-3 py-2">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
                      <input type="checkbox" checked={item.id in picked} onChange={() => toggleItem(item)} />
                      <span>{item.name}</span>
                    </label>
                    <Input type="number" inputMode="decimal" min="0" step="0.01" aria-label={`Amount for ${item.name}`} className="h-8 w-28" placeholder="₹" disabled={!(item.id in picked)} value={picked[item.id] ?? item.amount ?? ''} onChange={(e) => setPicked((p) => ({ ...p, [item.id]: e.target.value }))} />
                  </div>
                ))}
              </div>
              {lines.length > 0 && <p className="text-right text-sm font-semibold">Total {formatCurrency(lines.reduce((n, l) => n + (l.amount || 0), 0))}</p>}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            {items.length === 0 && (
              <div className="space-y-2">
                <Label htmlFor="fine-amount">Amount to cut (₹)</Label>
                <Input id="fine-amount" type="number" inputMode="decimal" min="0" step="0.01" value={form.amount ?? ''} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} />
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="fine-date">Date</Label>
              <Input id="fine-date" type="date" max={istTodayStr()} value={form.fine_date || ''} onChange={(e) => setForm((f) => ({ ...f, fine_date: e.target.value }))} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="fine-notes">Notes (optional)</Label>
            <Input id="fine-notes" maxLength={500} value={form.notes || ''} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} placeholder="What happened" />
          </div>
          <p className="text-xs text-muted-foreground">The amount is cut from this person&apos;s salary in the payroll cycle that covers this date.</p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {fine ? 'Save' : 'Add fine'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** Add or edit a fine type (Violence, Shoes, Cleaning…) with its usual amount. */
function FineTypeDialog({ open, onOpenChange, type }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ name: '', default_amount: '', description: '', is_queue: false, branch_ids: [], items: [] })
  const [reasonAmounts, setReasonAmounts] = useState({}) // queue type: { [reason id]: amount }
  useEffect(() => {
    if (!open) return
    setForm({
      name: type?.name || '', default_amount: type?.default_amount != null ? String(type.default_amount) : '', description: type?.description || '',
      is_queue: !!type?.is_queue,
      branch_ids: type?.branch_ids || [],
      items: type?.is_queue ? [] : (type?.items || []).map((i) => ({ name: i.name, amount: i.amount != null ? String(i.amount) : '' })),
    })
    setReasonAmounts(Object.fromEntries((type?.items || []).filter((i) => i.queue_reason_id && i.amount != null).map((i) => [i.queue_reason_id, String(i.amount)])))
  }, [open, type])
  const { data: reasonsData } = useQuery({ queryKey: ['override-reasons'], queryFn: () => breakQueueService.getReasons(), enabled: open && form.is_queue })
  const reasons = reasonsData?.data || []
  const { data: branchesData } = useQuery({ queryKey: ['branches-active'], queryFn: () => branchService.getBranches({ is_active: 'true' }), enabled: open && form.is_queue })
  const branches = (branchesData?.data || []).filter((b) => b.is_salon !== false)
  const toggleBranch = (id) => setForm((f) => ({ ...f, branch_ids: f.branch_ids.includes(id) ? f.branch_ids.filter((x) => x !== id) : [...f.branch_ids, id] }))
  const setItem = (index, change) => setForm((f) => ({ ...f, items: f.items.map((it, i) => (i === index ? { ...it, ...change } : it)) }))

  const save = useMutation({
    mutationFn: (body) => (type ? fineService.updateFineType(type.id, body) : fineService.createFineType(body)),
    onSuccess: () => {
      toast.success(type ? 'Fine type updated' : 'Fine type added')
      queryClient.invalidateQueries({ queryKey: ['fine-types'] })
      queryClient.invalidateQueries({ queryKey: ['override-reasons'] })
      onOpenChange(false)
    },
    onError: (err) => toast.error(errMsg(err, 'Could not save the fine type')),
  })

  const submit = (e) => {
    e.preventDefault()
    if (!form.name.trim()) return toast.error('Enter a name')
    const amt = form.default_amount === '' ? null : Number(form.default_amount)
    if (amt !== null && !(amt > 0)) return toast.error('Usual amount must be more than 0, or left empty')
    if (form.is_queue && !reasonsData) return toast.error('The reasons are still loading')
    const items = form.is_queue
      ? reasons.map((r) => ({ name: r.name, amount: reasonAmounts[r.id] || null, queue_reason_id: r.id }))
      : form.items.filter((i) => i.name.trim() || i.amount).map((i) => ({ name: i.name.trim(), amount: i.amount || null }))
    if (items.some((i) => !i.name)) return toast.error('Every fine inside the type needs a name')
    if (items.some((i) => i.amount !== null && !(Number(i.amount) > 0))) return toast.error('Amounts must be more than 0, or left empty')
    save.mutate({ name: form.name.trim(), default_amount: amt, description: form.description || null, is_queue: form.is_queue, branch_ids: form.is_queue ? form.branch_ids : [], items })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{type ? 'Edit fine type' : 'Add fine type'}</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <div className="space-y-2">
            <Label htmlFor="ft-name">Name</Label>
            <Input id="ft-name" autoFocus maxLength={100} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Violence, Shoes, Cleaning" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ft-amount">Usual amount (₹, optional)</Label>
            <Input id="ft-amount" type="number" inputMode="decimal" min="0" step="0.01" value={form.default_amount} onChange={(e) => setForm((f) => ({ ...f, default_amount: e.target.value }))} placeholder="Filled in when giving this fine" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="ft-desc">Rule (optional)</Label>
            <Input id="ft-desc" maxLength={300} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="e.g. No outside shoes on the salon floor" />
          </div>
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={form.is_queue} onChange={(e) => setForm((f) => ({ ...f, is_queue: e.target.checked }))} />
            <span>Queue fine<span className="block text-xs text-muted-foreground">Added automatically from the reason chosen when someone is removed or skipped in the queue. One type per branch.</span></span>
          </label>
          {form.is_queue && (
            <div className="space-y-2">
              <Label>Branches (none ticked means all branches)</Label>
              <div className="space-y-1 rounded-md border px-3 py-2">
                {branches.map((b) => (
                  <label key={b.branch_id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input type="checkbox" checked={form.branch_ids.includes(b.branch_id)} onChange={() => toggleBranch(b.branch_id)} />
                    {b.name}
                  </label>
                ))}
              </div>
            </div>
          )}
          {form.is_queue ? (
            <div className="space-y-2">
              <Label>Fine for each reason (leave empty for no fine)</Label>
              <div className="divide-y rounded-md border">
                {reasons.map((r) => (
                  <div key={r.id} className="flex items-center gap-2 px-3 py-2">
                    <span className="min-w-0 flex-1 text-sm">{r.name}</span>
                    <Input type="number" inputMode="decimal" min="0" step="0.01" aria-label={`Fine for ${r.name}`} className="h-8 w-28" placeholder="No fine" value={reasonAmounts[r.id] ?? ''} onChange={(e) => setReasonAmounts((a) => ({ ...a, [r.id]: e.target.value }))} />
                  </div>
                ))}
                {reasonsData && reasons.length === 0 && <p className="px-3 py-2 text-sm text-amber-700">No reasons are set up in Settings → Queue &amp; Breaks.</p>}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label>Fines inside this type (optional)</Label>
              {form.items.map((item, i) => (
                <div key={i} className="flex items-center gap-2">
                  <Input aria-label="Fine name" maxLength={150} className="flex-1" placeholder="Name" value={item.name} onChange={(e) => setItem(i, { name: e.target.value })} />
                  <Input aria-label="Fine amount" type="number" inputMode="decimal" min="0" step="0.01" className="w-28" placeholder="₹" value={item.amount} onChange={(e) => setItem(i, { amount: e.target.value })} />
                  <Button type="button" size="sm" variant="ghost" aria-label="Remove this fine" onClick={() => setForm((f) => ({ ...f, items: f.items.filter((_, n) => n !== i) }))}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
              <Button type="button" size="sm" variant="outline" onClick={() => setForm((f) => ({ ...f, items: [...f.items, { name: '', amount: '' }] }))}><Plus className="mr-1 h-3.5 w-3.5" />Add a fine</Button>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {type ? 'Save' : 'Add type'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function FineTypesTab({ types, isLoading, canEdit }) {
  const [openBranches, setOpenBranches] = useState(null) // the queue type whose branch list is open
  const { data: branchesData } = useQuery({ queryKey: ['branches-active'], queryFn: () => branchService.getBranches({ is_active: 'true' }) })
  const branchName = (id) => branchesData?.data?.find((b) => b.branch_id === id)?.name || 'Branch'
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState(null)

  const toggle = useMutation({
    mutationFn: (t) => fineService.updateFineType(t.id, { is_active: !t.is_active }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fine-types'] }),
    onError: (err) => toast.error(errMsg(err, 'Could not update')),
  })
  const remove = useMutation({
    mutationFn: (t) => fineService.deleteFineType(t.id),
    onSuccess: () => { toast.success('Fine type deleted'); queryClient.invalidateQueries({ queryKey: ['fine-types'] }) },
    onError: (err) => toast.error(errMsg(err, 'Could not delete')),
  })

  return (
    <Card>
      <CardContent className="space-y-4 py-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">The rules you fine for. The usual amount is filled in when you give a fine of this type, and can still be changed.</p>
          {canEdit && <Button onClick={() => { setEditing(null); setDialogOpen(true) }}><Plus className="mr-2 h-4 w-4" />Add fine type</Button>}
        </div>
        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
        ) : types.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">No fine types yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Name</th>
                  <th className="py-2 pr-3 font-semibold">Rule</th>
                  <th className="py-2 pr-3 text-right font-semibold">Usual amount</th>
                  <th className="py-2 pr-3 text-right font-semibold">Fines</th>
                  <th className="py-2 font-semibold" />
                </tr>
              </thead>
              <tbody>
                {types.map((t) => (
                  <tr key={t.id} className="border-b last:border-0">
                    <td className="py-2.5 pr-3 font-medium">
                      {t.name}
                      {!t.is_active && <Badge variant="secondary" className="ml-2">Hidden</Badge>}
                      {t.is_queue && <Badge className="ml-2">Queue</Badge>}
                      {t.is_queue && (
                        <div className="mt-0.5">
                          <button type="button" aria-expanded={openBranches === t.id} onClick={() => setOpenBranches(openBranches === t.id ? null : t.id)} className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                            Branches
                            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${openBranches === t.id ? 'rotate-180' : ''}`} />
                          </button>
                          {openBranches === t.id && (
                            <ul className="mt-1 text-xs font-normal text-muted-foreground">
                              {(t.branch_ids?.length ? t.branch_ids.map(branchName) : (branchesData?.data || []).filter((b) => b.is_salon !== false).map((b) => b.name)).map((n) => <li key={n}>{n}</li>)}
                            </ul>
                          )}
                        </div>
                      )}
                      {t.items?.length > 0 && (
                        <div className="mt-0.5 text-xs font-normal text-muted-foreground">
                          {t.items.map((i) => `${i.name}${i.amount != null ? ` ${formatCurrency(i.amount)}` : ''}`).join(' · ')}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-muted-foreground">{t.description || '—'}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{t.default_amount != null ? formatCurrency(t.default_amount) : '—'}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{t.fine_count ?? 0}</td>
                    <td className="py-2.5 text-right">
                      {canEdit && (
                        <div className="inline-flex gap-1">
                          <Button size="sm" variant="ghost" aria-label={`Edit ${t.name}`} onClick={() => { setEditing(t); setDialogOpen(true) }}><Pencil className="h-4 w-4" /></Button>
                          <Button size="sm" variant="ghost" onClick={() => toggle.mutate(t)} disabled={toggle.isPending}>
                            {t.is_active ? 'Hide' : <><RotateCcw className="mr-1 h-3.5 w-3.5" />Show</>}
                          </Button>
                          {(t.fine_count ?? 0) === 0 && (
                            <Button size="sm" variant="ghost" className="text-rose-600 hover:text-rose-700" aria-label={`Delete ${t.name}`} onClick={() => setDeleting(t)}><Trash2 className="h-4 w-4" /></Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
      <FineTypeDialog open={dialogOpen} onOpenChange={(o) => { setDialogOpen(o); if (!o) setEditing(null) }} type={editing} />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => { if (!o) setDeleting(null) }}
        title="Delete fine type"
        description={`Delete "${deleting?.name}"? This cannot be undone.`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => { remove.mutate(deleting); setDeleting(null) }}
      />
    </Card>
  )
}

function FinesTab({ types, canManage }) {
  const queryClient = useQueryClient()
  const user = useSelector((s) => s.auth.user)
  const allBranches = isSuperRole(user?.role)
  const [filters, setFilters] = useState({ branch_id: allBranches ? '' : user?.branchId || '', fine_type_id: '', employee_id: '', start_date: '', end_date: '' })
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState(null)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState(null)

  const { data: branchesData } = useQuery({
    queryKey: ['branches-active'],
    queryFn: () => branchService.getBranches({ is_active: 'true' }),
  })
  const branches = (branchesData?.data || []).filter((b) => b.is_salon !== false)

  const params = Object.fromEntries(Object.entries({ ...filters, page, limit: 50 }).filter(([, v]) => v !== ''))
  const { data, isLoading } = useQuery({
    queryKey: ['fines', params],
    queryFn: () => fineService.getFines(params),
    placeholderData: (prev) => prev,
  })
  const rows = data?.data || []
  const pagination = data?.pagination
  const summary = data?.meta?.summary

  const { data: filterEmployeesData } = useQuery({
    queryKey: ['branch-employees', filters.branch_id],
    queryFn: () => branchService.getBranchEmployees(filters.branch_id),
    enabled: !!filters.branch_id,
  })
  const filterEmployees = filterEmployeesData?.data || []

  const remove = useMutation({
    mutationFn: (f) => fineService.deleteFine(f.id),
    onSuccess: () => { toast.success('Fine deleted'); queryClient.invalidateQueries({ queryKey: ['fines'] }) },
    onError: (err) => toast.error(errMsg(err, 'Could not delete')),
  })

  const setFilter = (key, value) => { setPage(1); setFilters((f) => ({ ...f, [key]: value, ...(key === 'branch_id' ? { employee_id: '' } : {}) })) }

  return (
    <Card>
      <CardContent className="space-y-4 py-5">
        <div className="flex flex-wrap items-end gap-3">
          {allBranches && (
            <div className="w-48 space-y-1">
              <Label className="text-xs">Branch</Label>
              <SearchableSelect compact options={[{ value: '', label: 'All branches' }, ...branches.map((b) => ({ value: b.branch_id, label: b.name }))]} value={filters.branch_id} onChange={(v) => setFilter('branch_id', v)} />
            </div>
          )}
          <div className="w-44 space-y-1">
            <Label className="text-xs">Fine type</Label>
            <SearchableSelect compact options={[{ value: '', label: 'All types' }, ...types.map((t) => ({ value: t.id, label: t.name }))]} value={filters.fine_type_id} onChange={(v) => setFilter('fine_type_id', v)} />
          </div>
          {filters.branch_id && (
            <div className="w-48 space-y-1">
              <Label className="text-xs">Staff member</Label>
              <SearchableSelect compact options={[{ value: '', label: 'Everyone' }, ...filterEmployees.map((e) => ({ value: e.employee_id, label: e.full_name }))]} value={filters.employee_id} onChange={(v) => setFilter('employee_id', v)} />
            </div>
          )}
          <div className="space-y-1">
            <Label className="text-xs" htmlFor="fines-from">From</Label>
            <Input id="fines-from" type="date" className="h-9 w-36" value={filters.start_date} max={filters.end_date || undefined} onChange={(e) => setFilter('start_date', e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs" htmlFor="fines-to">To</Label>
            <Input id="fines-to" type="date" className="h-9 w-36" value={filters.end_date} min={filters.start_date || undefined} onChange={(e) => setFilter('end_date', e.target.value)} />
          </div>
          <div className="ml-auto flex items-center gap-3">
            {summary && (
              <p className="text-sm text-muted-foreground">
                {summary.count} fine{summary.count === 1 ? '' : 's'} · <span className="font-semibold text-foreground">{formatCurrency(summary.total_amount)}</span>
              </p>
            )}
            {canManage && <Button onClick={() => { setEditing(null); setDialogOpen(true) }}><Plus className="mr-2 h-4 w-4" />Add fine</Button>}
          </div>
        </div>

        {isLoading && !data ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">No fines found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Date</th>
                  <th className="py-2 pr-3 font-semibold">Staff member</th>
                  <th className="py-2 pr-3 font-semibold">Fine type</th>
                  <th className="py-2 pr-3 text-right font-semibold">Amount</th>
                  {allBranches && <th className="py-2 pr-3 font-semibold">Branch</th>}
                  <th className="py-2 pr-3 font-semibold">Notes</th>
                  <th className="py-2 pr-3 font-semibold">Given by</th>
                  <th className="py-2 font-semibold" />
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => (
                  <tr key={f.id} className="border-b last:border-0">
                    <td className="whitespace-nowrap py-2.5 pr-3">{formatDate(f.fine_date)}</td>
                    <td className="py-2.5 pr-3 font-medium">{f.employee_name}</td>
                    <td className="py-2.5 pr-3"><Badge variant="secondary">{f.fine_type_name}</Badge>{f.item_name && <div className="mt-0.5 text-xs text-muted-foreground">{f.item_name}</div>}</td>
                    <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-rose-600">{formatCurrency(f.amount)}</td>
                    {allBranches && <td className="py-2.5 pr-3 text-muted-foreground">{f.branch_name || '—'}</td>}
                    <td className="max-w-[16rem] truncate py-2.5 pr-3 text-muted-foreground" title={f.notes || ''}>{f.notes || '—'}</td>
                    <td className="py-2.5 pr-3 text-muted-foreground">{f.created_by_name}</td>
                    <td className="py-2.5 text-right">
                      {canManage && (
                        <div className="inline-flex gap-1">
                          <Button size="sm" variant="ghost" aria-label="Edit fine" onClick={() => { setEditing(f); setDialogOpen(true) }}><Pencil className="h-4 w-4" /></Button>
                          <Button size="sm" variant="ghost" className="text-rose-600 hover:text-rose-700" aria-label="Delete fine" onClick={() => setDeleting(f)}><Trash2 className="h-4 w-4" /></Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pagination && pagination.totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 text-sm">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
            <span className="text-muted-foreground">Page {pagination.page} of {pagination.totalPages}</span>
            <Button size="sm" variant="outline" disabled={page >= pagination.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
          </div>
        )}
      </CardContent>
      <FineDialog
        open={dialogOpen}
        onOpenChange={(o) => { setDialogOpen(o); if (!o) setEditing(null) }}
        fine={editing}
        types={types}
        branches={branches}
        defaultBranchId={filters.branch_id || user?.branchId || ''}
        lockBranch={!allBranches}
      />
      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => { if (!o) setDeleting(null) }}
        title="Delete fine"
        description={`Delete the ${deleting ? formatCurrency(deleting.amount) : ''} fine for ${deleting?.employee_name}? It will no longer be cut from their salary.`}
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={() => { remove.mutate(deleting); setDeleting(null) }}
      />
    </Card>
  )
}

export default function FinesPage() {
  const can = useCan()
  const [tab, setTab] = useState('fines')
  const { data: typesData, isLoading: loadingTypes } = useQuery({
    queryKey: ['fine-types', 'all'],
    queryFn: () => fineService.getFineTypes({ all: 'true' }),
  })
  const types = typesData?.data || []

  const tabs = [
    ['fines', 'Fines given', Gavel],
    ['types', 'Fine types', Tags],
  ]

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Fines</h1>
        <p className="mt-1 max-w-2xl text-sm text-gray-500">
          Set your rules as fine types, then record a fine when someone breaks one. Each fine is cut from that person&apos;s salary in the payroll cycle that covers its date.
        </p>
      </div>
      <div className="inline-flex rounded-lg border bg-background p-1" role="tablist" aria-label="Fines">
        {tabs.map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${tab === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}
          >
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </div>
      {tab === 'fines'
        ? <FinesTab types={types} canManage={can('fines.manage')} />
        : <FineTypesTab types={types} isLoading={loadingTypes} canEdit={can('fines.types')} />}
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Eye, Pencil, Plus, Settings, Trash2, Zap } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectField } from '@/components/ui/select-field'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { usePaged } from '@/components/ui/pager'
import { useFitRows } from '@/hooks/useFitRows'
import { payrollService } from '@/services/payroll.service'
import { branchService } from '@/services/branch.service'
import { istTodayStr } from '@/components/reports/reportRange'
import { confirmAction } from '@/lib/dialogs'

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const STATUS = {
  draft: { label: 'Draft', cls: 'bg-secondary text-muted-foreground' },
  calculated: { label: 'Calculated', cls: 'bg-amber-100 text-amber-700' },
  approved: { label: 'Approved', cls: 'bg-sky-100 text-sky-700' },
  paid: { label: 'Paid', cls: 'bg-emerald-100 text-emerald-700' },
}
const STATUS_OPTIONS = [['all', 'All Status'], ...Object.entries(STATUS).map(([k, v]) => [k, v.label])]

function monthBounds(ym) {
  const [y, m] = ym.split('-').map(Number)
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
  return { start: `${ym}-01`, end: `${ym}-${String(last).padStart(2, '0')}`, label: `${MONTHS[m - 1]} ${y}` }
}
const fmt = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '-')
const errText = (e) => e?.response?.data?.error?.message || e?.response?.data?.message || e?.message || 'Something went wrong'

function SettingsDialog({ open, onClose }) {
  const qc = useQueryClient()
  const { data } = useQuery({ queryKey: ['payroll-settings'], queryFn: () => payrollService.getSettings().then((r) => r.data), enabled: open })
  const [pct, setPct] = useState(null)
  const shown = pct ?? (data ? String(data.overtime_extra_percent) : '')
  const n = Number(shown)
  const invalid = shown === '' || !Number.isFinite(n) || n < 0 || n > 500
  const save = useMutation({
    mutationFn: () => payrollService.saveSettings({ overtime_extra_percent: n }),
    onSuccess: () => { toast.success('Payroll settings saved'); qc.invalidateQueries({ queryKey: ['payroll-settings'] }); qc.invalidateQueries({ queryKey: ['payroll-cycle'] }); qc.invalidateQueries({ queryKey: ['payroll-employee'] }); setPct(null); onClose() },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) { setPct(null); onClose() } }}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader><DialogTitle>Payroll settings</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (!invalid) save.mutate() }}>
          <div className="space-y-1.5">
            <Label htmlFor="ps-ot">Overtime extra pay (%)</Label>
            <Input id="ps-ot" type="number" inputMode="decimal" min={0} max={500} step="any" value={shown} onChange={(e) => setPct(e.target.value)} />
            <p className="text-xs text-muted-foreground">Overtime hours are paid at the normal hourly rate plus this much extra. 50 means time and a half, 100 means double. A shift can set its own percentage; this one is used when it doesn't.</p>
          </div>
          <Button type="submit" className="w-full" disabled={invalid || save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function GenerateDialog({ open, onClose, branches, cycles, onCreated, editing = null }) {
  const today = istTodayStr()
  const isEdit = Boolean(editing)
  // normal = a salary cycle; bonus = incentives only for some days, added to the net pay of a cycle already made.
  const [kind, setKind] = useState('normal')
  const [parentId, setParentId] = useState('')
  const [topDays, setTopDays] = useState('')
  const [mustFrom, setMustFrom] = useState('')
  const [mustTo, setMustTo] = useState('')
  const parents = useMemo(() => (cycles || []).filter((c) => c.kind !== 'bonus' && c.status !== 'paid'), [cycles])
  const parent = parents.find((c) => c.id === parentId) || null
  const bonus = kind === 'bonus'
  const [mode, setMode] = useState('month')
  const [month, setMonth] = useState(today.slice(0, 7))
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [name, setName] = useState('')
  const [payDay, setPayDay] = useState('27')
  const [branchId, setBranchId] = useState('')
  const [notes, setNotes] = useState('')
  // Editing: start from the saved cycle. Kind, month and branch are fixed once it is made.
  useEffect(() => {
    if (!open || !editing) return
    const b = /^\d{4}-\d{2}-\d{2}$/.test(editing.period_start) ? monthBounds(editing.period_start.slice(0, 7)) : null
    setKind(editing.kind === 'bonus' ? 'bonus' : 'normal')
    setParentId(editing.parent_cycle_id || '')
    setFrom(editing.period_start); setTo(editing.period_end); setMonth(editing.period_start.slice(0, 7))
    setMode(b && b.start === editing.period_start && b.end === editing.period_end ? 'month' : 'custom')
    setName(editing.name || ''); setNotes(editing.notes || '')
    setPayDay(editing.pay_date ? String(Number(editing.pay_date.slice(8, 10))) : '27')
    setTopDays(editing.kind === 'bonus' ? String(editing.counted_days ?? '') : '')
    setMustFrom(editing.must_from || ''); setMustTo(editing.must_to || '')
    setBranchId(editing.branch_id || '')
  }, [open, editing])

  const bounds = useMemo(() => (/^\d{4}-\d{2}$/.test(month) ? monthBounds(month) : null), [month])
  const start = mode === 'month' && !bonus ? bounds?.start : from
  const end = mode === 'month' && !bonus ? bounds?.end : to
  const suggested = bonus ? (parent ? `Bonus · ${parent.name}` : '') : mode === 'month' ? bounds?.label || '' : ''
  const finalName = (name.trim() || suggested).trim()
  const bad = !start || !end || end < start
  // Pay day is a day of the month; it falls in the month the period ends, and short months use their last day.
  const dayNum = Math.min(31, Math.max(1, parseInt(payDay, 10) || 0))
  const payDate = useMemo(() => {
    if (!end || !payDay) return null
    const [y, m] = end.split('-').map(Number)
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate()
    const d = `${y}-${String(m).padStart(2, '0')}-${String(Math.min(dayNum, last)).padStart(2, '0')}`
    return d < start ? null : d
  }, [end, start, payDay, dayNum])

  // The pay day is also the number of days paid for: required hours = hours a day x this many days (never more than the period has).
  const countedDays = start && end && end >= start && payDay ? Math.min(dayNum, Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1) : null
  // Bonus: how many of the period's days (the best ones by incentive) are paid.
  const span = start && end && end >= start ? Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1 : 0
  const top = topDays === '' ? span : Number(topDays)
  const badTop = bonus && (!Number.isInteger(top) || top < 1 || top > span)
  const badMust = bonus && Boolean(mustFrom || mustTo) && (!mustFrom || !mustTo || mustFrom > mustTo || mustFrom < start || mustTo > end)
  const pickParent = (id) => {
    setParentId(id)
    const p = parents.find((c) => c.id === id)
    // Start from the parent's dates; the owner narrows them to the bonus days.
    if (p) { setFrom(p.period_start); setTo(p.period_end) }
  }

  const create = useMutation({
    mutationFn: () => {
      const body = bonus
        ? { name: finalName, period_start: start, period_end: end, counted_days: top, must_from: mustFrom || null, must_to: mustTo || null, notes: notes.trim() || null }
        : { name: finalName, period_start: start, period_end: end, pay_date: payDate || null, counted_days: countedDays, notes: notes.trim() || null }
      if (isEdit) return payrollService.updateCycle(editing.id, body)
      return payrollService.createCycle(bonus
        ? { ...body, kind: 'bonus', parent_cycle_id: parentId }
        : { ...body, branch_id: branchId || null })
    },
    onSuccess: (res) => {
      toast.success(isEdit ? 'Cycle saved' : `${bonus ? 'Bonus' : 'Pay'} cycle "${res.data.name}" created`)
      if (isEdit) { ['payroll-cycle', 'payroll-employee'].forEach((k) => qc.invalidateQueries({ queryKey: [k] })) } else { setName(''); setNotes(''); setPayDay('27'); setTopDays(''); setMustFrom(''); setMustTo('') }
      onCreated(res.data); onClose()
    },
    onError: (e) => toast.error(errText(e)),
  })

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="sm:max-w-[640px]">
        <DialogHeader><DialogTitle>{isEdit ? 'Edit Payroll Cycle' : 'Generate Payroll Cycle'}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (finalName && !bad && !(bonus && ((!parentId && !isEdit) || badTop || badMust))) create.mutate() }}>
          <div className="space-y-1.5">
            <Label>Cycle type</Label>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Cycle type">
              {[['normal', 'Normal payroll', 'Salary from attendance'], ['bonus', 'Bonus cycle', 'Incentives only, added to a month']].map(([k, label, hint]) => (
                <button key={k} type="button" role="radio" aria-checked={kind === k} disabled={isEdit} onClick={() => setKind(k)}
                  className={`rounded-md border px-3 py-2 text-left transition-colors ${kind === k ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-muted/50'} ${isEdit ? 'cursor-not-allowed opacity-60' : ''}`}>
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block text-[11px] text-muted-foreground">{hint}</span>
                </button>
              ))}
            </div>
          </div>
          {bonus && (
            <div className="space-y-1.5">
              <Label htmlFor="pc-parent">Add to month</Label>
              {isEdit
                ? <Input id="pc-parent" value={editing.parent_name || ''} disabled readOnly />
                : (
                  <SelectField id="pc-parent" value={parentId} onChange={(e) => pickParent(e.target.value)} className="h-10 w-full">
                    <option value="">Pick a generated cycle…</option>
                    {parents.map((c) => <option key={c.id} value={c.id}>{c.name} ({fmt(c.period_start)} to {fmt(c.period_end)}{c.branch ? ` · ${c.branch}` : ''})</option>)}
                  </SelectField>
                )}
              <p className="text-xs text-muted-foreground">The bonus is added to this cycle's net pay and covers the same staff.</p>
            </div>
          )}
          {!bonus && <div className="inline-flex rounded-md border bg-muted/50 p-0.5" role="radiogroup" aria-label="Period type">
            {[['month', 'Month'], ['custom', 'Custom dates']].map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => setMode(k)}
                className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${mode === k ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{label}</button>
            ))}
          </div>}
          {mode === 'month' && !bonus ? (
            <div className="space-y-1.5">
              <Label htmlFor="pc-month">Pay Period</Label>
              <Input id="pc-month" type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
              {bounds && <p className="text-xs text-muted-foreground">{fmt(bounds.start)} to {fmt(bounds.end)}</p>}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5"><Label htmlFor="pc-from">Starts</Label><Input id="pc-from" type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></div>
              <div className="space-y-1.5"><Label htmlFor="pc-to">Ends</Label><Input id="pc-to" type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></div>
            </div>
          )}
          {bonus && (
            <div className="space-y-1.5">
              <Label htmlFor="pc-top">Best days paid</Label>
              <Input id="pc-top" type="number" inputMode="numeric" min={1} max={span || undefined} step={1} value={topDays} placeholder={span ? String(span) : ''} onChange={(e) => setTopDays(e.target.value.replace(/\D/g, '').slice(0, 3))} />
              <p className={`text-xs ${badTop && span ? 'text-destructive' : 'text-muted-foreground'}`}>{span ? `The incentive of the ${Number.isInteger(top) ? top : '—'} best of these ${span} days (by the day's total) is paid. No salary is paid for them.` : 'Pick the dates first.'}</p>
            </div>
          )}
          {bonus && (
            <div className="space-y-1.5">
              <Label>Days he must be present (optional)</Label>
              <div className="grid grid-cols-2 gap-3">
                <Input aria-label="First compulsory day" type="date" value={mustFrom} min={start || undefined} max={mustTo || end || undefined} onChange={(e) => setMustFrom(e.target.value)} />
                <Input aria-label="Last compulsory day" type="date" value={mustTo} min={mustFrom || start || undefined} max={end || undefined} onChange={(e) => setMustTo(e.target.value)} />
              </div>
              <p className={`text-xs ${badMust ? 'text-destructive' : 'text-muted-foreground'}`}>Each day counts up to the hours a day; the hours short are taken as a % of the required hours (hours a day x these days) and cut from the bonus. One missed day of 10 cuts 10%.</p>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="pc-name">Name</Label>
            <Input id="pc-name" value={name} maxLength={100} placeholder={suggested || 'e.g. Diwali bonus cycle'} onChange={(e) => setName(e.target.value)} />
          </div>
          {!bonus && <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="pc-branch">Covers</Label>
              {isEdit
                ? <Input id="pc-branch" value={editing.branch || 'All branches'} disabled readOnly />
                : (
                  <SelectField id="pc-branch" value={branchId} onChange={(e) => setBranchId(e.target.value)} className="h-10 w-full">
                    <option value="">All branches</option>
                    {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name}</option>)}
                  </SelectField>
                )}
            </div>
            <div className="space-y-1.5"><Label htmlFor="pc-pay">Pay day of month</Label><Input id="pc-pay" type="number" inputMode="numeric" min={1} max={31} value={payDay} onChange={(e) => setPayDay(e.target.value.replace(/\D/g, '').slice(0, 2))} />
              <p className="text-xs text-muted-foreground">{payDate ? `Paid on ${fmt(payDate)}` : 'No pay date'}{countedDays ? ` · ${countedDays} days counted` : ''}</p></div>
          </div>}
          <div className="space-y-1.5"><Label htmlFor="pc-notes">Notes (optional)</Label><Input id="pc-notes" value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} /></div>
          {bad && start && end && <p role="alert" className="text-sm text-destructive">The period must end on or after its start.</p>}
          <p className="text-[11px] text-muted-foreground">{isEdit ? 'Changes apply to this cycle only; the cycle type and branch cannot be changed.' : bonus ? 'Creates a draft bonus cycle. Set each person\'s full-attendance months on their page.' : 'Creates a draft cycle. Salary calculation from attendance comes in the next step.'}</p>
          <Button type="submit" className="w-full" disabled={!finalName || bad || create.isPending || (bonus && ((!parentId && !isEdit) || badTop || badMust))}>
            <Zap className="mr-1.5 h-4 w-4" />{create.isPending ? (isEdit ? 'Saving…' : 'Generating…') : (isEdit ? 'Save changes' : 'Generate Cycle')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export default function PayrollPage() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const fit = useFitRows()

  const { data, isLoading, isFetching, error } = useQuery({ queryKey: ['payroll-cycles'], queryFn: () => payrollService.listCycles().then((r) => r.data || []) })
  const { data: branchData } = useQuery({ queryKey: ['branches', 'payroll'], queryFn: () => branchService.getBranches({ is_active: 'true' }) })
  const branches = (branchData?.data || []).filter((b) => b.is_salon !== false)
  const cycles = data || []

  const remove = useMutation({
    mutationFn: (id) => payrollService.deleteCycle(id),
    onSuccess: () => { toast.success('Cycle deleted'); qc.invalidateQueries({ queryKey: ['payroll-cycles'] }) },
    onError: (e) => toast.error(errText(e)),
  })

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return cycles
      .filter((c) => (status === 'all' || c.status === status) && (!q || c.name.toLowerCase().includes(q) || (c.branch || '').toLowerCase().includes(q)))
      .sort((a, b) => (a.period_start < b.period_start ? 1 : -1))
  }, [cycles, search, status])
  const paged = usePaged(filtered, fit.pageSize ?? 20, 'page')
  const hasFilters = search || status !== 'all'
  const inProgress = cycles.filter((c) => c.status !== 'paid').length
  const paid = cycles.filter((c) => c.status === 'paid').length

  const openCycle = (c) => navigate(`/payroll/cycle/${c.id}`)
  const askDelete = async (c) => {
    if (c.status !== 'draft' || remove.isPending) return // only a draft can be deleted
    if (await confirmAction(`Delete the cycle "${c.name}"?`)) remove.mutate(c.id)
  }
  const addKey = 'ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground'

  return (
    <DataList
      fit={fit}
      title="Payroll"
      subtitle="Pay cycles and payouts."
      headerActions={
        <>
          <Button size="sm" variant="outline" onClick={() => setSettingsOpen(true)}><Settings className="mr-1.5 h-4 w-4" />Settings<Kbd className="ml-2">s</Kbd></Button>
          <Button size="sm" onClick={() => setOpen(true)}><Plus className="mr-1.5 h-4 w-4" />Generate cycle<Kbd className={addKey}>a</Kbd></Button>
        </>
      }
      summary={
        <span className="flex gap-4 text-sm">
          <span><b className="tabular-nums">{cycles.length}</b> <span className="text-muted-foreground">pay cycles</span></span>
          <span><b className="tabular-nums">{inProgress}</b> <span className="text-muted-foreground">in progress</span></span>
          <span><b className="tabular-nums">{paid}</b> <span className="text-muted-foreground">paid</span></span>
        </span>
      }
      search={{ value: search, onChange: setSearch, placeholder: 'Search by name or branch...' }}
      plainFilters
      filters={
        <>
          <SelectField aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-9 w-40 shrink-0 rounded-md border bg-background px-2 text-sm">
            {STATUS_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </SelectField>
          {hasFilters && <Button variant="ghost" size="sm" onClick={() => { setSearch(''); setStatus('all') }}>Clear</Button>}
        </>
      }
      columns={[
        {
          header: 'Period',
          cell: (c) => (<><span className="font-semibold">{c.name}</span>{c.kind === 'bonus' && <span className="ml-1.5 rounded-full bg-fuchsia-100 px-1.5 py-0.5 text-[10px] font-semibold text-fuchsia-700" title={`Added to ${c.parent_name}`}>Bonus · {c.parent_name}</span>} <span className="text-xs text-muted-foreground">{fmt(c.period_start)} to {fmt(c.period_end)} · {c.days} days{c.kind === 'bonus' ? ` · best ${c.counted_days} paid` : ''}</span></>),
        },
        { header: 'Covers', cell: (c) => c.branch || 'All branches' },
        { header: 'Employees', className: 'text-right tabular-nums', cell: (c) => c.staff_count },
        { header: 'Pay date', className: 'whitespace-nowrap', cell: (c) => fmt(c.pay_date) },
        {
          header: 'Status', wrap: true,
          cell: (c) => { const s = STATUS[c.status] || STATUS.draft; return <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${s.cls}`}>{s.label}</span> },
        },
        {
          header: 'Actions', className: 'text-right', actions: true, wrap: true,
          cell: (c) => (
            <>
              <Button variant="ghost" size="icon" aria-label={`Open ${c.name}`} onClick={() => openCycle(c)}><Eye className="h-4 w-4" /></Button>
              {c.status !== 'paid' && <Button variant="ghost" size="icon" aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}><Pencil className="h-4 w-4" /></Button>}
              {c.status === 'draft' && (
                <Button variant="ghost" size="icon" aria-label={`Delete ${c.name}`} disabled={remove.isPending} onClick={() => askDelete(c)}>
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              )}
            </>
          ),
        },
      ]}
      rows={paged.pageItems}
      rowKey={(c) => c.id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText={`Could not load the cycles. ${errText(error)}`}
      emptyTitle="No pay cycles yet"
      emptyHint='Press a to generate a payroll period.'
      filtered={!!hasFilters}
      onClearFilters={() => { setSearch(''); setStatus('all') }}
      paging={{ page: paged.page, totalPages: paged.totalPages, total: paged.total, setPage: paged.setPage }}
      onOpen={openCycle}
      actions={{ e: { run: (c) => c.status !== 'paid' && setEditing(c), label: 'edit' }, x: { run: askDelete, label: 'delete draft' } }}
      global={{ a: { run: () => setOpen(true), label: 'generate cycle' }, s: { run: () => setSettingsOpen(true), label: 'settings' } }}
      noun="pay cycles"
    >
      <GenerateDialog open={!!editing} editing={editing} onClose={() => setEditing(null)} branches={branches} cycles={cycles} onCreated={() => qc.invalidateQueries({ queryKey: ['payroll-cycles'] })} />
      <SettingsDialog open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <GenerateDialog open={open} onClose={() => setOpen(false)} branches={branches} cycles={cycles} onCreated={() => qc.invalidateQueries({ queryKey: ['payroll-cycles'] })} />
    </DataList>
  )
}

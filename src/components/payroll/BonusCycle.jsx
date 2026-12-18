import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowDownWideNarrow, ArrowLeft, ArrowUpNarrowWide, Banknote, CalendarCheck, Download, Eye, Gift, Link2, Pencil, Plus, Search, Trash2, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Pager, usePaged } from '@/components/ui/pager'
import { printCycle } from '@/components/payroll/exportPayroll'
import EditCycleDialog from '@/components/payroll/EditCycleDialog'
import StaffReportButton from '@/components/payroll/StaffReport'
import { payrollService } from '@/services/payroll.service'
import { formatCurrency } from '@/lib/utils'
import { clockHours } from '@/lib/attendanceGrid'
import { useCanSeePayrollMoney } from '@/lib/permissions'

const errText = (e) => e?.response?.data?.error?.message || e?.message || 'Something went wrong'
const fmt = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '-')
const dayLabel = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' })
const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100
const STATUS = { draft: 'bg-secondary text-muted-foreground', calculated: 'bg-amber-100 text-amber-700', approved: 'bg-sky-100 text-sky-700', paid: 'bg-emerald-100 text-emerald-700' }

function Stat({ icon: Icon, tone, value, label }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border bg-card p-4 shadow-sm">
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tone}`}><Icon className="h-[18px] w-[18px]" /></div>
      <div className="min-w-0">
        <p className="truncate text-lg font-semibold leading-none">{value}</p>
        <p className="mt-1 truncate text-xs font-medium text-muted-foreground">{label}</p>
      </div>
    </div>
  )
}

function Mini({ label, value, tone = '' }) {
  return (
    <div className="rounded-lg border bg-card px-3 py-2">
      <p className={`text-base font-semibold tabular-nums ${tone}`}>{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  )
}

/** The best days to pay, editable while the cycle (and the month it is added to) is not paid. */
function TopDays({ cycle, onSaved }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState('')
  const save = useMutation({
    mutationFn: () => {
      const n = Number(text)
      if (!Number.isInteger(n) || n < 1 || n > cycle.days) throw new Error(`Best days must be a whole number from 1 to ${cycle.days}.`)
      return payrollService.setCountedDays(cycle.id, n)
    },
    onSuccess: () => { toast.success('Best days saved'); setEditing(false); onSaved() },
    onError: (e) => toast.error(errText(e)),
  })
  if (editing) {
    return (
      <span className="flex items-center gap-2">
        Best days paid
        <Input type="number" min="1" max={cycle.days} step="1" className="h-7 w-20" value={text} onChange={(e) => setText(e.target.value)} />
        <Button size="sm" className="h-7" disabled={save.isPending} onClick={() => save.mutate()}>Save</Button>
        <Button size="sm" variant="ghost" className="h-7" onClick={() => setEditing(false)}>Cancel</Button>
      </span>
    )
  }
  return (
    <span className="flex items-center gap-1">
      Incentive of the best <b className="text-foreground">{cycle.top_days}</b> of {cycle.days} days is paid
      {cycle.status !== 'paid' && <Button size="sm" variant="ghost" className="h-7 px-2" onClick={() => { setText(String(cycle.top_days)); setEditing(true) }}><Pencil className="mr-1 h-3 w-3" />Edit</Button>}
    </span>
  )
}

/** A bonus cycle: no salary, only each person's best-days incentive and full-attendance bonus. */
export function BonusCycleView({ data }) {
  const navigate = useNavigate()
  const qc = useQueryClient()
  const showMoney = useCanSeePayrollMoney()
  const [search, setSearch] = useState('')
  const { cycle: c, totals: t } = data
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return data.employees.filter((e) => !q || e.name.toLowerCase().includes(q) || (e.employee_code || '').toLowerCase().includes(q))
  }, [data, search])
  const paged = usePaged(rows, 10, 'page')
  const open = (e) => navigate(`/payroll/cycle/${c.id}/employee/${e.employee_id}`)
  const refresh = () => { qc.invalidateQueries({ queryKey: ['payroll-cycle'] }); qc.invalidateQueries({ queryKey: ['payroll-employee'] }) }
  const headers = ['Employee', 'Days worked', 'Best days', ...(showMoney ? ['Incentive (best days)', 'Full months', 'Attendance bonus', ...(c.must_from ? ['Hours bonus'] : []), 'Extra', ...(c.must_from ? ['Cut'] : []), 'Total bonus'] : []), '']

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <Button variant="ghost" size="icon" aria-label="Back to payroll" onClick={() => navigate('/payroll')}><ArrowLeft className="h-4 w-4" /></Button>
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-900">{c.name}
            <span className="rounded-full bg-fuchsia-100 px-2 py-0.5 text-[11px] font-semibold text-fuchsia-700">Bonus</span>
            <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS[c.status] || STATUS.draft}`}>{c.status}</span>
          </h1>
          <p className="text-sm text-gray-500">{fmt(c.period_start)} to {fmt(c.period_end)} · {c.days} days · {c.branch || 'All branches'}</p>
          {c.parent_cycle_id && (
            <p className="flex items-center gap-1 text-sm text-gray-500"><Link2 className="h-3.5 w-3.5" />Added to the net pay of
              <button type="button" className="font-medium text-primary hover:underline" onClick={() => navigate(`/payroll/cycle/${c.parent_cycle_id}`)}>{c.parent_name}</button>
            </p>
          )}
          <div className="text-sm text-gray-500"><TopDays cycle={c} onSaved={refresh} /></div>
          {c.notes && <p className="text-sm text-gray-500">{c.notes}</p>}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => { if (!printCycle(data, data.employees, showMoney)) toast.error('Allow pop-ups to export') }}><Download className="mr-2 h-4 w-4" />Export PDF</Button>
          <EditCycleDialog cycle={c} onSaved={refresh} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Users} tone="bg-sky-100 text-sky-600" value={t.employees} label="Employees" />
        {showMoney && <>
          <Stat icon={Banknote} tone="bg-purple-100 text-purple-600" value={formatCurrency(t.net_pay)} label="Total bonus" />
          <Stat icon={Gift} tone="bg-emerald-100 text-emerald-600" value={formatCurrency(t.incentive_bonus)} label={`Incentive of the best ${c.top_days} days`} />
          <Stat icon={CalendarCheck} tone="bg-amber-100 text-amber-600" value={formatCurrency(t.attendance_bonus)} label="Full-attendance bonus" />
          {t.hours_bonus > 0 && <Stat icon={CalendarCheck} tone="bg-sky-100 text-sky-600" value={formatCurrency(t.hours_bonus)} label="Hours bonus" />}
          {t.extra_bonus > 0 && <Stat icon={Gift} tone="bg-fuchsia-100 text-fuchsia-600" value={formatCurrency(t.extra_bonus)} label="Extra bonuses" />}
        </>}
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
        <Input className="pl-9" placeholder="Search employee..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
        {rows.length === 0 ? <p className="py-12 text-center text-sm text-muted-foreground">No employees found.</p> : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow>{headers.map((h, i) => <TableHead key={h || i} className={`whitespace-nowrap uppercase ${i > 0 ? 'text-right' : ''}`}>{h}</TableHead>)}</TableRow></TableHeader>
              <TableBody>
                {paged.pageItems.map((e) => (
                  <TableRow key={e.employee_id} className="cursor-pointer hover:bg-muted/40" title={`Open ${e.name}'s bonus`} onClick={() => open(e)}>
                    <TableCell className="whitespace-nowrap">
                      <p className="text-xs font-semibold">{e.name}</p>
                      <p className="text-[11px] capitalize text-muted-foreground">{e.employee_code ? `${e.employee_code} · ` : ''}{e.role}</p>
                    </TableCell>
                    <TableCell className="text-right tabular-nums">{e.days_worked}</TableCell>
                    <TableCell className="text-right tabular-nums">{e.top_days} of {e.days_in_cycle}</TableCell>
                    {showMoney && <>
                      <TableCell className="text-right tabular-nums text-emerald-700">{e.incentive_bonus ? formatCurrency(e.incentive_bonus) : '-'}</TableCell>
                      <TableCell className="text-right tabular-nums">{e.attendance_months || '-'}</TableCell>
                      <TableCell className="text-right tabular-nums text-emerald-700">{e.attendance_bonus ? formatCurrency(e.attendance_bonus) : '-'}</TableCell>
                      {c.must_from && <TableCell className="text-right tabular-nums text-emerald-700" title={e.hours_bonus ? `${clockHours(e.hours_used)} h × ${formatCurrency(e.hours_rate)}` : undefined}>{e.hours_bonus ? formatCurrency(e.hours_bonus) : '-'}</TableCell>}
                      <TableCell className="text-right tabular-nums text-emerald-700" title={(e.extra_items || []).map((i) => `${i.label}: ${formatCurrency(i.amount)}`).join('\n') || undefined}>{e.extra_bonus ? formatCurrency(e.extra_bonus) : '-'}</TableCell>
                      {c.must_from && <TableCell className="text-right tabular-nums text-red-600" title={e.must ? `${e.must.short_hours ?? 0} h short of ${e.must.required_hours ?? 0} h` : undefined}>{e.cut_percent > 0 ? `${e.cut_percent}% · -${formatCurrency(e.cut_amount)}` : '-'}</TableCell>}
                      <TableCell className="text-right font-semibold tabular-nums">{formatCurrency(e.bonus_amount)}</TableCell>
                    </>}
                    <TableCell className="text-right" onClick={(ev) => ev.stopPropagation()}>
                      <Button variant="ghost" size="icon" aria-label={`View ${e.name}`} onClick={() => open(e)}><Eye className="h-4 w-4" /></Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
      <Pager {...paged} />
      <p className="text-xs text-muted-foreground">A bonus cycle pays no salary. Each person gets the daily and star incentive of their best {c.top_days} days in these dates (by the day's total), plus the full-attendance bonus (months × amount a month) set on their page. The total is added as Bonus to the net pay of {c.parent_name || 'the month it is linked to'}.</p>
    </div>
  )
}

/** Months the person was fully present, and what each one pays. */
function AttendanceBonus({ cycleId, employeeId, row, locked, onSaved }) {
  const [months, setMonths] = useState('')
  const [perMonth, setPerMonth] = useState('')
  useEffect(() => {
    setMonths(row.attendance_months ? String(row.attendance_months) : '')
    setPerMonth(row.attendance_per_month ? String(row.attendance_per_month) : '')
  }, [row.attendance_months, row.attendance_per_month])
  const m = months === '' ? 0 : Number(months)
  const p = perMonth === '' ? 0 : Number(perMonth)
  const invalid = !Number.isInteger(m) || m < 0 || m > 120 || !Number.isFinite(p) || p < 0
  const save = useMutation({
    mutationFn: () => payrollService.saveAttendanceBonus(cycleId, employeeId, { attendance_months: m || null, attendance_per_month: p || null }),
    onSuccess: () => { toast.success('Attendance bonus saved'); onSaved() },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold">Full-attendance months</h3>
        <p className="text-xs text-muted-foreground">How many months the person was fully present, and what each such month pays. Bonus = months × amount a month. You count the months yourself.</p>
      </div>
      <form className="flex flex-wrap items-end gap-3 rounded-lg border px-4 py-3" onSubmit={(e) => { e.preventDefault(); if (!invalid && !locked) save.mutate() }}>
        <label className="text-xs">Months fully present
          <Input type="number" min="0" max="120" step="1" className="mt-1 h-8 w-28" value={months} placeholder="0" disabled={locked} onChange={(e) => setMonths(e.target.value)} />
        </label>
        <label className="text-xs">Amount a month (₹)
          <Input type="number" min="0" step="1" className="mt-1 h-8 w-28" value={perMonth} placeholder="0" disabled={locked} onChange={(e) => setPerMonth(e.target.value)} />
        </label>
        <Button type="submit" size="sm" disabled={invalid || locked || save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        <p className="basis-full text-sm">
          {m || 0} month{m === 1 ? '' : 's'} × {formatCurrency(p)} = <b className="tabular-nums text-emerald-700">{formatCurrency(r2((m || 0) * p))}</b>
        </p>
      </form>
    </section>
  )
}

/** Pay for the hours present in the compulsory days: hours x rate an hour. The hours start as the real ones and can be changed (e.g. reduced). */
function HoursBonus({ cycleId, employeeId, row, locked, onSaved }) {
  const actual = row.hours_actual ?? 0
  const [hours, setHours] = useState('')
  const [rate, setRate] = useState('')
  useEffect(() => {
    setHours(String(row.hours_used ?? actual))
    setRate(row.hours_rate ? String(row.hours_rate) : '')
  }, [row.hours_used, row.hours_rate, actual])
  const h = hours === '' ? 0 : Number(hours)
  const r = rate === '' ? 0 : Number(rate)
  const invalid = !Number.isFinite(h) || h < 0 || !Number.isFinite(r) || r < 0
  const changed = !invalid && r2(h) !== r2(actual)
  const save = useMutation({
    mutationFn: () => payrollService.saveHoursBonus(cycleId, employeeId, { hours: changed ? r2(h) : null, rate: r || null }),
    onSuccess: () => { toast.success('Hours bonus saved'); onSaved() },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold">Hours bonus</h3>
        <p className="text-xs text-muted-foreground">Hours present in the compulsory days, from check-in to check-out less break (the "Hours – break" row) ({fmt(row.must.must_from)} to {fmt(row.must.must_to)}) × amount an hour. You can change the hours, for example to reduce them. The compulsory-days cut is taken from the total bonus, this included.</p>
      </div>
      <form className="flex flex-wrap items-end gap-3 rounded-lg border px-4 py-3" onSubmit={(e) => { e.preventDefault(); if (!invalid && !locked) save.mutate() }}>
        <label className="text-xs">Hours
          <Input type="number" min="0" step="0.01" className="mt-1 h-8 w-28" value={hours} placeholder="0" disabled={locked} onChange={(e) => setHours(e.target.value)} />
        </label>
        <label className="text-xs">Amount an hour (₹)
          <Input type="number" min="0" step="1" className="mt-1 h-8 w-28" value={rate} placeholder="0" disabled={locked} onChange={(e) => setRate(e.target.value)} />
        </label>
        <Button type="submit" size="sm" disabled={invalid || locked || save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        {changed && <Button type="button" size="sm" variant="ghost" disabled={locked} onClick={() => setHours(String(actual))}>Use real hours</Button>}
        <p className="basis-full text-sm">
          {clockHours(h)} h × {formatCurrency(r)} = <b className="tabular-nums text-emerald-700">{formatCurrency(r2(h * r))}</b>
          <span className="ml-2 text-xs text-muted-foreground">Real hours present: {clockHours(actual)}{changed ? ' (changed)' : ''}</span>
        </p>
      </form>
    </section>
  )
}

/** Any number of extra amounts (label + amount) the owner adds for this person. The compulsory-days cut applies to them too. */
function ExtraBonuses({ cycleId, employeeId, row, locked, onSaved }) {
  const [items, setItems] = useState([])
  useEffect(() => { setItems((row.extra_items || []).map((i) => ({ label: i.label, amount: String(i.amount) }))) }, [row.extra_items])
  const set = (i, k, v) => setItems((list) => list.map((x, n) => (n === i ? { ...x, [k]: v } : x)))
  const total = r2(items.reduce((n, i) => n + (Number(i.amount) || 0), 0))
  const invalid = items.some((i) => !i.label.trim() || i.amount === '' || !(Number(i.amount) >= 0))
  const save = useMutation({
    mutationFn: () => payrollService.saveExtraBonuses(cycleId, employeeId, { items: items.map((i) => ({ label: i.label.trim(), amount: Number(i.amount) })) }),
    onSuccess: () => { toast.success('Extra bonuses saved'); onSaved() },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold">Extra bonuses</h3>
        <p className="text-xs text-muted-foreground">Add any amounts you want to give this person, each with a name (festival, top seller…). The compulsory-days cut is taken from the total bonus, these included.</p>
      </div>
      <form className="space-y-2 rounded-lg border px-4 py-3" onSubmit={(e) => { e.preventDefault(); if (!invalid && !locked) save.mutate() }}>
        {items.length === 0 && <p className="text-sm text-muted-foreground">No extra bonuses.</p>}
        {items.map((i, n) => (
          <div key={n} className="flex items-end gap-3">
            <label className="flex-1 text-xs">Name
              <Input className="mt-1 h-8" maxLength={80} value={i.label} placeholder="e.g. Festival bonus" disabled={locked} onChange={(e) => set(n, 'label', e.target.value)} />
            </label>
            <label className="text-xs">Amount (₹)
              <Input type="number" min="0" step="1" className="mt-1 h-8 w-32" value={i.amount} placeholder="0" disabled={locked} onChange={(e) => set(n, 'amount', e.target.value)} />
            </label>
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label="Remove" disabled={locked} onClick={() => setItems((list) => list.filter((_, x) => x !== n))}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" size="sm" variant="outline" disabled={locked || items.length >= 20} onClick={() => setItems((list) => [...list, { label: '', amount: '' }])}><Plus className="mr-1 h-3.5 w-3.5" />Add extra</Button>
          <Button type="submit" size="sm" disabled={invalid || locked || save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
          <p className="ml-auto text-sm">Total extra <b className="tabular-nums text-emerald-700">{formatCurrency(total)}</b></p>
        </div>
      </form>
    </section>
  )
}

const SORTS = [
  ['date', 'By day'],
  ['desc', 'Highest to lowest'],
  ['asc', 'Lowest to highest'],
]

/** Every day of the bonus cycle with its incentive; the best days (by total) are the ones paid. */
function BonusDays({ days, top }) {
  const [sort, setSort] = useState('desc')
  const sorted = useMemo(() => {
    const list = [...days]
    if (sort === 'desc') list.sort((a, b) => a.rank - b.rank)
    else if (sort === 'asc') list.sort((a, b) => b.rank - a.rank)
    return list
  }, [days, sort])
  const counted = days.filter((d) => d.counted)
  const sum = (list, k) => r2(list.reduce((n, d) => n + (d[k] || 0), 0))
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">Incentive, day by day</h3>
          <p className="text-xs text-muted-foreground">The {top} days with the highest total are paid (marked Paid); the rest are not.</p>
        </div>
        <div className="inline-flex rounded-md border bg-muted/50 p-0.5" role="radiogroup" aria-label="Sort days">
          {SORTS.map(([k, label]) => (
            <button key={k} type="button" role="radio" aria-checked={sort === k} onClick={() => setSort(k)}
              className={`flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors ${sort === k ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
              {k === 'desc' && <ArrowDownWideNarrow className="h-3.5 w-3.5" />}{k === 'asc' && <ArrowUpNarrowWide className="h-3.5 w-3.5" />}{label}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader><TableRow>{['Rank', 'Day', 'Earned', 'Stars', 'Daily incentive', 'Star incentive', 'Total', ''].map((h, i) => <TableHead key={h || i} className={`whitespace-nowrap text-xs uppercase ${i > 1 ? 'text-right' : ''}`}>{h}</TableHead>)}</TableRow></TableHeader>
          <TableBody>
            {sorted.map((d) => (
              <TableRow key={d.date} className={d.counted ? '' : 'text-muted-foreground'}>
                <TableCell className="tabular-nums">{d.rank}</TableCell>
                <TableCell className="whitespace-nowrap">{dayLabel(d.date)}</TableCell>
                <TableCell className="text-right tabular-nums">{d.earnings ? formatCurrency(d.earnings) : '-'}</TableCell>
                <TableCell className="text-right tabular-nums">{d.stars || '-'}</TableCell>
                <TableCell className="text-right tabular-nums">{d.daily_incentive ? formatCurrency(d.daily_incentive) : '-'}</TableCell>
                <TableCell className="text-right tabular-nums">{d.daily_star_incentive ? formatCurrency(d.daily_star_incentive) : '-'}</TableCell>
                <TableCell className="text-right font-medium tabular-nums">{formatCurrency(d.total)}</TableCell>
                <TableCell className="text-right">{d.counted ? <span className="rounded-full bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">Paid</span> : <span className="text-[10px]">Not counted</span>}</TableCell>
              </TableRow>
            ))}
            <TableRow className="border-t-2 bg-muted/40 font-semibold">
              <TableCell />
              <TableCell>Best {counted.length} days</TableCell>
              <TableCell className="text-right tabular-nums">{formatCurrency(sum(counted, 'earnings'))}</TableCell>
              <TableCell className="text-right tabular-nums">{sum(counted, 'stars')}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCurrency(sum(counted, 'daily_incentive'))}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCurrency(sum(counted, 'daily_star_incentive'))}</TableCell>
              <TableCell className="text-right tabular-nums">{formatCurrency(sum(counted, 'total'))}</TableCell>
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>
      </div>
    </section>
  )
}

/** One person on a bonus cycle: the incentive day table and the full-attendance months, nothing else. */
/** Compulsory days: the hours of each day (capped at hours a day), the hours short, and the cut taken from the bonus. */
/** Hours a day of the person (kept on the staff record, the same box as on the pay cycle page). Required hours = hours a day x compulsory days. */
function HoursADay({ cycleId, employeeId, value, locked, onSaved }) {
  const [text, setText] = useState('')
  useEffect(() => { setText(value == null ? '' : String(value)) }, [value])
  const save = useMutation({
    mutationFn: () => {
      const n = text === '' ? null : Number(text)
      if (n != null && !(n >= 0 && n <= 24)) throw new Error('Hours a day must be between 0 and 24.')
      return payrollService.saveWorkingHours(cycleId, employeeId, { default_working_hours: n })
    },
    onSuccess: () => { toast.success('Hours a day saved'); onSaved() },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-xs">Hours a day
        <Input type="number" min="0" max="24" step="0.25" className="mt-1 h-8 w-28" value={text} disabled={locked} onChange={(e) => setText(e.target.value)} />
      </label>
      {!locked && <Button type="button" size="sm" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save'}</Button>}
      <span className="pb-1.5 text-xs text-muted-foreground">Kept on the staff record; it also sets the hours a day used for this person's pay.</span>
    </div>
  )
}

function MustDays({ row, grid, cycleId, employeeId, locked, onSaved, after }) {
  const m = row.must
  const hm = (h) => { const t = Math.round(Number(h || 0) * 60); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` }
  const hasHours = Boolean(m.hours_a_day)
  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-base font-semibold">Compulsory days</h2>
        <p className="text-xs text-muted-foreground">
          {fmt(m.must_from)} to {fmt(m.must_to)} · {m.must_days} days. Two cuts come off the bonus: each missed day cuts {m.must_days ? Math.round((100 / m.must_days) * 100) / 100 : 0}% (1 of {m.must_days}), and on the days he came, the hours short of {hasHours ? `${m.hours_a_day} h a day` : 'the hours a day'} are cut as a % of the required hours{hasHours ? ` (${m.must_days} x ${m.hours_a_day} = ${hm(m.required_hours)} h)` : ''}.
          {!hasHours && ' Set the hours a day below; until then only the missed-day cut applies.'}
        </p>
      </div>
      <HoursADay cycleId={cycleId} employeeId={employeeId} value={m.hours_a_day} locked={locked} onSaved={onSaved} />
      {after}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Mini label={`Missed days of ${m.must_days}`} value={`${m.missed_days} → ${m.missed_cut_percent}%`} tone={m.missed_days ? 'text-red-600' : ''} />
        <Mini label="Required hours" value={hasHours ? hm(m.required_hours) : 'Hours a day not set'} />
        <Mini label="Hours short (days he came) → %" value={hasHours ? `${hm(m.short_hours)} → ${m.hours_cut_percent}%` : 'Not applied'} tone={hasHours && m.short_hours > 0 ? 'text-red-600' : 'text-muted-foreground'} />
        <Mini label="Total cut" value={`${m.cut_percent}%`} tone={m.cut_percent > 0 ? 'text-red-600' : ''} />
        <Mini label="Bonus before cut (all parts)" value={formatCurrency(row.bonus_before_cut)} />
        <Mini label="Cut → bonus paid" value={`-${formatCurrency(row.cut_amount)} → ${formatCurrency(row.bonus_amount)}`} />
      </div>
      {grid && <div className="overflow-x-auto">{grid}</div>}
      {!grid && m.days && (
        <div className="overflow-x-auto rounded-xl border bg-card">
          <Table>
            <TableHeader><TableRow><TableHead>Date</TableHead><TableHead className="text-right">Hours</TableHead><TableHead className="text-right">Counted</TableHead><TableHead className="text-right">Short</TableHead></TableRow></TableHeader>
            <TableBody>
              {m.days.map((d) => (
                <TableRow key={d.date}>
                  <TableCell className="whitespace-nowrap">{fmt(d.date)}{d.missed && <span className="ml-2 rounded-full bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">Missed</span>}</TableCell>
                  <TableCell className="text-right tabular-nums">{hm(d.hours)}</TableCell>
                  <TableCell className="text-right tabular-nums">{hm(d.counted_hours)}</TableCell>
                  <TableCell className={`text-right tabular-nums ${d.short_hours > 0 ? 'text-red-600' : ''}`}>{d.short_hours > 0 ? hm(d.short_hours) : '-'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}

export function BonusEmployeeView({ data, cycleId, employeeId, onSaved, grid, onBack }) {
  const navigate = useNavigate()
  const showMoney = useCanSeePayrollMoney()
  const row = data.pay_row
  const c = data.cycle
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <Button variant="ghost" size="icon" aria-label="Back to the bonus cycle" onClick={onBack || (() => navigate(`/payroll/cycle/${cycleId}`))}><ArrowLeft className="h-4 w-4" /></Button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{data.employee.name}{data.employee.code ? <span className="ml-2 text-sm font-normal text-muted-foreground">{data.employee.code}</span> : null}</h1>
          <p className="text-sm text-gray-500">{c.name} (bonus) · {fmt(c.period_start)} to {fmt(c.period_end)}{c.parent_name ? ` · added to ${c.parent_name}` : ''}</p>
        </div>
        <div className="ml-auto"><StaffReportButton employeeId={employeeId} name={data.employee.name} from={c.period_start} to={c.period_end} /></div>
      </div>
      {!showMoney ? <p className="text-sm text-muted-foreground">Bonus amounts are shown to the owner only.</p>
        : !row ? <p className="text-sm text-muted-foreground">This person is not in this bonus cycle.</p> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Mini label={`Incentive of best ${row.top_days} days`} value={formatCurrency(row.incentive_bonus)} tone="text-emerald-700" />
            <Mini label="Full-attendance bonus" value={formatCurrency(row.attendance_bonus)} tone="text-emerald-700" />
            {row.hours_bonus > 0 && <Mini label="Hours bonus" value={formatCurrency(row.hours_bonus)} tone="text-emerald-700" />}
            {row.extra_bonus > 0 && <Mini label="Extra bonuses" value={formatCurrency(row.extra_bonus)} tone="text-emerald-700" />}
            <Mini label="Total bonus" value={formatCurrency(row.bonus_amount)} />
            <Mini label="Days worked" value={`${row.days_worked} of ${row.days_in_cycle}`} />
          </div>
          {(() => {
            const attendance = (
              <>
                <AttendanceBonus cycleId={cycleId} employeeId={employeeId} row={row} locked={c.status === 'paid'} onSaved={onSaved} />
                {row.must && <HoursBonus cycleId={cycleId} employeeId={employeeId} row={row} locked={c.status === 'paid'} onSaved={onSaved} />}
                <ExtraBonuses cycleId={cycleId} employeeId={employeeId} row={row} locked={c.status === 'paid'} onSaved={onSaved} />
              </>
            )
            // The full-attendance box sits right under Hours a day; with no compulsory days it stands alone.
            return row.must
              ? <MustDays row={row} grid={grid} cycleId={cycleId} employeeId={employeeId} locked={c.status === 'paid'} onSaved={onSaved} after={attendance} />
              : attendance
          })()}
          <BonusDays days={data.bonus?.days || []} top={row.top_days} />
        </div>
      )}
    </div>
  )
}

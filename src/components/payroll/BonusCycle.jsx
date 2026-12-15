import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ArrowDownWideNarrow, ArrowLeft, ArrowUpNarrowWide, Banknote, CalendarCheck, Eye, Gift, Link2, Pencil, Search, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Pager, usePaged } from '@/components/ui/pager'
import { payrollService } from '@/services/payroll.service'
import { formatCurrency } from '@/lib/utils'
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
  const paged = usePaged(rows, 10)
  const open = (e) => navigate(`/payroll/cycle/${c.id}/employee/${e.employee_id}`)
  const refresh = () => { qc.invalidateQueries({ queryKey: ['payroll-cycle'] }); qc.invalidateQueries({ queryKey: ['payroll-employee'] }) }
  const headers = ['Employee', 'Days worked', 'Best days', ...(showMoney ? ['Incentive (best days)', 'Full months', 'Attendance bonus', 'Total bonus'] : []), '']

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
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={Users} tone="bg-sky-100 text-sky-600" value={t.employees} label="Employees" />
        {showMoney && <>
          <Stat icon={Banknote} tone="bg-purple-100 text-purple-600" value={formatCurrency(t.net_pay)} label="Total bonus" />
          <Stat icon={Gift} tone="bg-emerald-100 text-emerald-600" value={formatCurrency(t.incentive_bonus)} label={`Incentive of the best ${c.top_days} days`} />
          <Stat icon={CalendarCheck} tone="bg-amber-100 text-amber-600" value={formatCurrency(t.attendance_bonus)} label="Full-attendance bonus" />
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
  const [days, setDays] = useState('')
  const [perMonth, setPerMonth] = useState('')
  useEffect(() => {
    setMonths(row.attendance_months ? String(row.attendance_months) : '')
    setDays(row.attendance_days != null ? String(row.attendance_days) : '27')
    setPerMonth(row.attendance_per_month ? String(row.attendance_per_month) : '')
  }, [row.attendance_months, row.attendance_days, row.attendance_per_month])
  const m = months === '' ? 0 : Number(months)
  const d = days === '' ? null : Number(days)
  const p = perMonth === '' ? 0 : Number(perMonth)
  const invalid = !Number.isInteger(m) || m < 0 || m > 120 || (d != null && (!Number.isInteger(d) || d < 1 || d > 31)) || !Number.isFinite(p) || p < 0
  const save = useMutation({
    mutationFn: () => payrollService.saveAttendanceBonus(cycleId, employeeId, { attendance_months: m || null, attendance_days: d, attendance_per_month: p || null }),
    onSuccess: () => { toast.success('Attendance bonus saved'); onSaved() },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold">Full-attendance months</h3>
        <p className="text-xs text-muted-foreground">How many months the person came for at least the set number of days, and what each such month pays. Bonus = months × amount a month.</p>
      </div>
      <form className="flex flex-wrap items-end gap-3 rounded-lg border px-4 py-3" onSubmit={(e) => { e.preventDefault(); if (!invalid && !locked) save.mutate() }}>
        <label className="text-xs">Months fully present
          <Input type="number" min="0" max="120" step="1" className="mt-1 h-8 w-28" value={months} placeholder="0" disabled={locked} onChange={(e) => setMonths(e.target.value)} />
        </label>
        <label className="text-xs">Days that make a full month
          <Input type="number" min="1" max="31" step="1" className="mt-1 h-8 w-28" value={days} disabled={locked} onChange={(e) => setDays(e.target.value)} />
        </label>
        <label className="text-xs">Amount a month (₹)
          <Input type="number" min="0" step="1" className="mt-1 h-8 w-28" value={perMonth} placeholder="0" disabled={locked} onChange={(e) => setPerMonth(e.target.value)} />
        </label>
        <Button type="submit" size="sm" disabled={invalid || locked || save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        <p className="basis-full text-sm">
          {m || 0} month{m === 1 ? '' : 's'}{d ? ` of ${d}+ days` : ''} × {formatCurrency(p)} = <b className="tabular-nums text-emerald-700">{formatCurrency(r2((m || 0) * p))}</b>
        </p>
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
export function BonusEmployeeView({ data, cycleId, employeeId, onSaved }) {
  const navigate = useNavigate()
  const showMoney = useCanSeePayrollMoney()
  const row = data.pay_row
  const c = data.cycle
  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <Button variant="ghost" size="icon" aria-label="Back to the bonus cycle" onClick={() => navigate(`/payroll/cycle/${cycleId}`)}><ArrowLeft className="h-4 w-4" /></Button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{data.employee.name}{data.employee.code ? <span className="ml-2 text-sm font-normal text-muted-foreground">{data.employee.code}</span> : null}</h1>
          <p className="text-sm text-gray-500">{c.name} (bonus) · {fmt(c.period_start)} to {fmt(c.period_end)}{c.parent_name ? ` · added to ${c.parent_name}` : ''}</p>
        </div>
      </div>
      {!showMoney ? <p className="text-sm text-muted-foreground">Bonus amounts are shown to the owner only.</p>
        : !row ? <p className="text-sm text-muted-foreground">This person is not in this bonus cycle.</p> : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Mini label={`Incentive of best ${row.top_days} days`} value={formatCurrency(row.incentive_bonus)} tone="text-emerald-700" />
            <Mini label="Full-attendance bonus" value={formatCurrency(row.attendance_bonus)} tone="text-emerald-700" />
            <Mini label="Total bonus" value={formatCurrency(row.bonus_amount)} />
            <Mini label="Days worked" value={`${row.days_worked} of ${row.days_in_cycle}`} />
          </div>
          <AttendanceBonus cycleId={cycleId} employeeId={employeeId} row={row} locked={c.status === 'paid'} onSaved={onSaved} />
          <BonusDays days={data.bonus?.days || []} top={row.top_days} />
        </div>
      )}
    </div>
  )
}

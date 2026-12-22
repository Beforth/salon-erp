import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import StaffReportButton from '@/components/payroll/StaffReport'
import { KIND_LABEL, KIND_TONE, DayWorkDrawer, MarkDayDrawer, hhmm, shiftLabel } from '@/components/reports/AttendanceDrawers'
import { payrollService } from '@/services/payroll.service'
import { formatCurrency } from '@/lib/utils'
import { arrival, clockHours, duration } from '@/lib/attendanceGrid'
import { confirmAction } from '@/lib/dialogs'
import { useCanSeePayrollMoney } from '@/lib/permissions'
import { BonusEmployeeView } from '@/components/payroll/BonusCycle'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const errText = (e) => e?.response?.data?.error?.message || e?.message || 'Something went wrong'
const day = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' })
const short = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })

function Section({ title, hint, children }) {
  return (
    <section className="space-y-2">
      <div>
        <h3 className="text-sm font-semibold">{title}</h3>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </section>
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

/** Choose which advances this cycle takes back from the employee, and how much of each. */
function Advances({ cycleId, employeeId, advances, locked, onSaved }) {
  const qc = useQueryClient()
  const [take, setTake] = useState({})
  useEffect(() => { setTake(Object.fromEntries(advances.map((a) => [a.expense_id, a.deduct > 0 ? String(a.deduct) : '']))) }, [advances])
  const amt = (a) => Math.max(0, Number(take[a.expense_id]) || 0)
  const over = advances.some((a) => amt(a) > a.outstanding + 0.001)
  const total = advances.reduce((n, a) => n + amt(a), 0)
  const save = useMutation({
    mutationFn: () => payrollService.saveAdvances(cycleId, employeeId, advances.filter((a) => amt(a) > 0).map((a) => ({ expense_id: a.expense_id, amount: amt(a) }))),
    onSuccess: () => { toast.success('Advance deductions saved'); qc.invalidateQueries({ queryKey: ['payroll-cycle', cycleId] }); onSaved() },
    onError: (e) => toast.error(errText(e)),
  })
  if (advances.length === 0) return <p className="text-sm text-muted-foreground">No advances to recover.</p>
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader><TableRow>
            {['Given on', 'Note', 'Advance', 'Still to recover', 'Deduct now'].map((h, i) => <TableHead key={h} className={`whitespace-nowrap text-xs uppercase ${i >= 2 ? 'text-right' : ''}`}>{h}</TableHead>)}
          </TableRow></TableHeader>
          <TableBody>
            {advances.map((a) => (
              <TableRow key={a.expense_id}>
                <TableCell className="whitespace-nowrap">{short(a.date)}</TableCell>
                <TableCell className="text-muted-foreground">{a.note || '-'}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCurrency(a.amount)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCurrency(a.outstanding)}</TableCell>
                <TableCell className="w-36 text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <Input type="number" min={0} max={a.outstanding} step="1" disabled={locked} aria-label={`Deduct from the advance of ${short(a.date)}`}
                      className="h-8 w-24 text-right" value={take[a.expense_id] ?? ''} placeholder="0" onChange={(e) => setTake({ ...take, [a.expense_id]: e.target.value })} />
                    <Button type="button" variant="outline" size="sm" className="h-8 px-2 text-xs" disabled={locked} onClick={() => setTake({ ...take, [a.expense_id]: String(a.outstanding) })}>All</Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {over && <p role="alert" className="text-sm text-destructive">You can't deduct more than what is still left on an advance.</p>}
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm">Deducting <b className="tabular-nums">{formatCurrency(total)}</b> from this salary</p>
        <Button size="sm" disabled={over || locked || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save deductions'}</Button>
      </div>
    </div>
  )
}

function Line({ label, value, sign, strong }) {
  return (
    <div className={`flex items-center justify-between gap-3 py-1 text-sm ${strong ? 'border-t pt-2 font-semibold' : ''}`}>
      <span className={strong ? '' : 'text-muted-foreground'}>{label}</span>
      <span className={`tabular-nums ${sign === '-' ? 'text-red-600' : sign === '+' ? 'text-emerald-700' : ''}`}>{sign && !strong ? sign : ''} {formatCurrency(value)}</span>
    </div>
  )
}

/** How the amount to give is made up, from the figures shown in the list. */
/** One step of the salary formula: what it is, how it is worked out, and the figure. */
/** Hours as whole days: hours ÷ hours a day, rounded (half a day or more counts as the next day). */
function hoursAsDays(hours, perDay) {
  if (hours == null || !perDay) return null
  return Math.round(Number(hours) / Number(perDay))
}

function Step({ label, how, value, days }) {
  return (
    <div className="rounded-lg border bg-card px-3 py-2">
      <p className="text-base font-semibold tabular-nums">{value}{days != null && <span className="ml-2 text-xs font-medium text-muted-foreground">≈ {days} {days === 1 ? 'day' : 'days'}</span>}</p>
      <p className="text-[11px] font-medium">{label}</p>
      <p className="text-[11px] text-muted-foreground">{how}</p>
    </div>
  )
}

function PaySummary({ row }) {
  const hourly = row.pay_basis === 'hours'
  const base = row.base_salary || 0
  const days = row.counted_days
  const perDay = days ? base / days : null
  const otRate = hourly ? row.hourly_rate * (1 + row.overtime_extra_percent / 100) : null
  const dash = (v, f) => (v == null ? '—' : f(v))
  return (
    <Section title="Amount to give" hint={hourly ? undefined : 'Hours a day is not set below, so there is no per hour charge yet and no salary is counted. Set it to work the salary out.'}>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Step label="Base salary" how="From the staff record" value={formatCurrency(base)} />
        <Step label="Per day charge" how={`Base salary ÷ ${days} salary days`} value={dash(perDay, formatCurrency)} />
        <Step label="Per hour charge" how={`Per day ÷ ${row.default_working_hours ?? '—'} hours a day`} value={hourly ? formatCurrency(row.hourly_rate) : '—'} />
        <Step label="Worked hours" how={hourly ? `${clockHours(row.actual_hours)} actual − ${clockHours(row.fine_hours)} late and short hours${row.blocked_overtime_hours > 0 ? ` (${clockHours(row.blocked_overtime_hours)} h past shifts with no overtime allowed not counted)` : ''}` : 'Actual hours − late and short hours'} value={hourly ? clockHours(row.worked_hours) : '—'} days={hourly ? hoursAsDays(row.worked_hours, row.default_working_hours) : null} />
        <Step label="Normal hours" how={hourly
          ? `${clockHours(row.worked_hours)} worked (after late and short) − ${clockHours(row.overtime_hours)} overtime paid${row.moved_hours > 0 ? `. ${clockHours(row.moved_hours)} of the ${clockHours(row.grid_overtime_hours)} OT is not paid as overtime: worked hours must first reach the required ${clockHours(row.expected_hours)}` : ''}`
          : 'Worked − OT (topped up from OT to the required hours when worked is above them)'} value={hourly ? clockHours(row.pay_hours) : '—'} days={hourly ? hoursAsDays(row.pay_hours, row.default_working_hours) : null} />
        <Step label="Salary for hours" how="Per hour × normal hours" value={hourly ? formatCurrency(row.salary_payable - row.overtime_pay) : '—'} />
        <Step label="Overtime paid" how={hourly ? `${clockHours(row.overtime_hours)} h${row.moved_hours > 0 ? ` (${clockHours(row.grid_overtime_hours)} OT − ${clockHours(row.moved_hours)} moved)` : ''} × ${formatCurrency(otRate)} (per hour + ${row.overtime_extra_percent}%)` : `OT left × (per hour + ${row.overtime_extra_percent}%)`} value={hourly ? formatCurrency(row.overtime_pay) : '—'} />
        <Step label="Required hours" how={`${row.default_working_hours ?? '—'} hours a day × ${days} days`} value={hourly ? clockHours(row.expected_hours) : '—'} />
      </div>
      <div className="rounded-lg border px-4 py-2">
        <Line label="Salary for hours" value={row.salary_payable - row.overtime_pay} />
        {row.overtime_pay > 0 && <Line label="Overtime pay" value={row.overtime_pay} sign="+" />}
        <Line label="Incentive" value={row.incentive_amount} sign="+" />
        <Line label="Punctuality reward" value={row.punctuality_amount} sign="+" />
        {(row.bonuses || []).map((b) => (
          <div key={b.cycle_id}>
            <Line label={`Bonus: ${b.name} · incentive`} value={b.incentive_bonus} sign="+" />
            {b.attendance_bonus > 0 && <Line label={`Bonus: ${b.name} · full attendance`} value={b.attendance_bonus} sign="+" />}
            {b.hours_bonus > 0 && <Line label={`Bonus: ${b.name} · hours (${clockHours(b.hours_used)} h × ${formatCurrency(b.hours_rate)})`} value={b.hours_bonus} sign="+" />}
            {(b.extra_items || []).filter((i) => i.amount > 0).map((i, n) => <Line key={n} label={`Bonus: ${b.name} · ${i.label}`} value={i.amount} sign="+" />)}
            {b.cut_amount > 0 && <Line label={`Bonus cut: ${b.name} · ${b.cut_percent}% (${b.missed_days} missed day${b.missed_days === 1 ? '' : 's'} ${b.missed_cut_percent}%${b.hours_cut_percent > 0 ? ` + short hours ${clockHours(b.short_hours)} h ${b.hours_cut_percent}%` : ''})`} value={b.cut_amount} sign="-" />}
          </div>
        ))}
        <Line label="Unpaid expenses owed" value={row.expenses_due} sign="+" />
        <Line label="Late fine" value={row.late_amount} sign="-" />
        {row.short_amount > 0 && <Line label="Shift completion fine" value={row.short_amount} sign="-" />}
        {(row.fines || []).map((f) => (
          <Line key={f.id} label={`Fine: ${f.type} (${f.date})${f.notes ? ` · ${f.notes}` : ''}`} value={f.amount} sign="-" />
        ))}
        <Line label="Advances deducted" value={row.advance_deduction} sign="-" />
        <Line label="Net to give" value={row.net_pay} strong />
      </div>
    </Section>
  )
}

const SHORT_KIND = { present: 'P', half_day: 'Half', leave: 'L', absent: 'A', unmarked: '-' }
const total = (rows, key) => Math.round(rows.reduce((n, r) => n + (Number(r[key]) || 0), 0) * 100) / 100
const arrivalOf = (r) => arrival(hhmm(r.check_in), (r.shift || r.planned_shift)?.start)
const hoursCell = (value) => (value ? clockHours(value) : '')
/** 151 → ["2 hr", "31 min"], 45 → ["45 min"]. */
const hrMin = (mins) => [mins >= 60 && `${Math.floor(mins / 60)} hr`, mins % 60 > 0 && `${Math.round(mins % 60)} min`].filter(Boolean)
const ARRIVAL = {
  early: { sign: '+', tone: 'text-emerald-700', label: 'Early by' },
  late: { sign: '-', tone: 'text-red-600', label: 'Late by' },
}
const MISSED_TONE = 'bg-amber-200 text-amber-900'
// A whole column is tinted for a day on leave. Absent is shown by its red "A" alone.
const DAY_TONE = { leave: 'bg-sky-50' }
// Minutes helpers for the day grid. Times are shop wall clock; the hours are the ones counted to the system check-out.
// Whole minutes, as the times are shown, so the hours always add up from what is on screen.
const stamp = (t) => Date.parse(`${String(t).slice(0, 16)}:00Z`)
const spanMin = (r) => (r.check_in && r.check_out ? Math.max(0, Math.round((stamp(r.check_out) - stamp(r.check_in)) / 60000)) : null)
const shiftMin = (r) => {
  const sh = r.shift || r.planned_shift
  const [a, b] = [sh?.start, sh?.end].map((t) => (/^\d{1,2}:\d{2}$/.test(t || '') ? Number(t.split(':')[0]) * 60 + Number(t.split(':')[1]) : null))
  return a == null || b == null ? null : (b <= a ? b + 1440 - a : b - a)
}
// Hours counted to the system check-out, from the minutes shown; the saved hours when there is no such time.
const countedMin = (r) => (r.check_in && r.system_check_out ? Math.max(0, Math.round((stamp(r.system_check_out) - stamp(r.check_in)) / 60000) - (r.break_minutes || 0)) : (r.hours ? Math.round(Number(r.hours) * 60) : 0))
const worked = (r) => r.kind === 'present' || r.kind === 'half_day'
// Hours worked between check-in and check-out, less the break. A day with no check-out has only the counted hours.
const netMin = (r) => (spanMin(r) == null ? (countedMin(r) || null) : Math.max(0, spanMin(r) - (r.break_minutes || 0)))
const shortMin = (r) => (worked(r) && r.check_in && shiftMin(r) != null && netMin(r) != null ? Math.max(0, shiftMin(r) - netMin(r)) : 0)
// Time past the end of the shift on a day worked.
const extraMin = (r) => (worked(r) && shiftMin(r) != null ? Math.max(0, countedMin(r) - shiftMin(r)) : 0)
// A shift can have "overtime allowed" unchecked: time past its end is then shown in red and not counted at all.
const otAllowed = (r) => (r.shift || r.planned_shift)?.overtime_allowed !== false
const overMin = (r) => (otAllowed(r) ? extraMin(r) : 0)
const blockedMin = (r) => (otAllowed(r) ? 0 : extraMin(r))
// The hours that count toward pay: the counted hours less any time past a shift with no overtime allowed.
const paidMin = (r) => countedMin(r) - blockedMin(r)
const NO_OT_TITLE = 'Overtime is not allowed on this shift, so this time is not counted in hours or overtime'
const minCell = (m, tone = '') => (m ? <span className={tone}>{clockHours(m / 60)}</span> : '')

const DAY_ROWS = [
  ['Status', (r) => (r.kind === 'absent'
    ? <span title="Absent" className="text-xs font-bold text-red-600">A</span>
    : <span title={[KIND_LABEL[r.kind], r.late && 'Late', r.overtime && 'Overtime'].filter(Boolean).join(', ')} className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${KIND_TONE[r.kind]}`}>
      {SHORT_KIND[r.kind] || r.kind}{r.late ? ' · Late' : ''}
    </span>)],
  ['Shift', (r) => {
    const sh = r.shift || r.planned_shift
    return sh && (
      <span title={shiftLabel(sh)} className="block text-[10px] leading-tight text-muted-foreground">
        {sh.start}<br />{sh.end}
        {sh.overtime_allowed === false && <span title="Overtime not allowed on this shift" className="block font-semibold text-red-600">No OT</span>}
      </span>
    )
  }],
  ['Check in', (r) => hhmm(r.check_in)],
  ['Check out', (r) => (r.missed_punch_out
    ? <span title={r.check_out ? 'No punch-out: the system filled this time in' : 'No punch-out'} className={`rounded px-1 py-0.5 font-semibold ${MISSED_TONE}`}>{hhmm(r.check_out) || 'Missed'}</span>
    : hhmm(r.check_out))],
  ['Working hours', (r) => minCell(spanMin(r))],
  ['Break', (r) => (r.break_minutes ? <span className="block leading-tight">{hrMin(r.break_minutes).map((part) => <span key={part} className="block whitespace-nowrap">{part}</span>)}</span> : '')],
  ['Hours − break', (r) => (spanMin(r) == null ? '' : minCell(Math.max(0, spanMin(r) - (r.break_minutes || 0))))],
  ['Short by', (r) => minCell(shortMin(r), 'text-red-600')],
  ['Last bill'],
  ['System check out', (r) => r.system_check_out && <span title={r.missed_punch_out ? 'Missed punch-out: the last bill' : 'Left early: the check-out. Otherwise the later of the time the shift hours are complete and the last bill'}>{hhmm(r.system_check_out)}</span>],
  ['Hours', (r) => minCell(countedMin(r))],
  ['Overtime', (r) => (blockedMin(r)
    ? <span title={NO_OT_TITLE} className="font-semibold text-red-600">{clockHours(blockedMin(r) / 60)}</span>
    : minCell(overMin(r), 'text-emerald-700'))],
  ['Early / Late', (r) => {
    const a = arrivalOf(r)
    if (!a) return ''
    const look = ARRIVAL[a.kind]
    // Hours above minutes ("-5h" over "7m") so a long value stays inside its narrow column.
    return (
      <span title={`${look.label} ${duration(a.minutes)}`} className={`block font-medium leading-tight ${look.tone}`}>
        {duration(a.minutes).split(' ').map((part, i) => <span key={part} className="block whitespace-nowrap">{i === 0 && look.sign}{part}</span>)}
      </span>
    )
  }],
  ['Punctuality reward', (r) => (r.punctuality
    ? <span title={r.punctuality.rules.join(', ')} className="text-emerald-700">{formatCurrency(r.punctuality.amount)}</span>
    : '')],
  ['Late cut hrs', (r) => hoursCell(r.late_hours)],
  ['Penalty hrs', (r) => hoursCell(r.penalty_hours)],
  ['Late fine', (r) => r.late_amount ? <span className="text-red-600">{formatCurrency(r.late_amount)}</span> : ''],
  ['Notes', (r) => r.notes && <span title={r.notes} className="block truncate px-1 text-[10px] text-muted-foreground">{r.notes}</span>],
]

// Rows that are money, shown to the owner and developer only.
const MONEY_ROWS = new Set(['Late fine', 'Punctuality reward'])

// What the sticky "Total" column shows for a row; rows not listed stay empty.
const HOUR_TOTALS = { 'Late cut hrs': 'late_hours', 'Penalty hrs': 'penalty_hours', Hours: 'hours' }
function rowTotal(label, rows, shortHours) {
  // Short by: the hours cut for short shifts (set in the shift settings, editable for the cycle), with the days short as a hint.
  if (label === 'Short by') {
    const days = new Set(rows.filter((r) => shortMin(r)).map((r) => r.date)).size
    return days || shortHours > 0
      ? <span className="block leading-tight text-red-600"><span className="block">{clockHours(shortHours || 0)}</span><span className="block text-[10px] font-medium">{days} {days === 1 ? 'day' : 'days'}</span></span> : ''
  }
  if (label === 'Overtime') {
    const paid = rows.reduce((n, r) => n + overMin(r), 0)
    const blocked = rows.reduce((n, r) => n + blockedMin(r), 0)
    if (!blocked) return minCell(paid, 'text-emerald-700')
    return (
      <span className="block leading-tight">
        {paid > 0 && <span className="block text-emerald-700">{clockHours(paid / 60)}</span>}
        <span title="Past shifts with no overtime allowed: not counted" className="block text-[10px] font-medium text-red-600">{clockHours(blocked / 60)} not counted</span>
      </span>
    )
  }
  if (label === 'Punctuality reward') {
    const sum = rows.reduce((n, r) => n + (r.punctuality?.amount || 0), 0)
    return sum ? <span className="text-emerald-700">{formatCurrency(sum)}</span> : ''
  }
  if (label === 'Working hours') return minCell(rows.reduce((n, r) => n + (spanMin(r) || 0), 0))
  if (label === 'Hours − break') return minCell(rows.reduce((n, r) => n + (spanMin(r) == null ? 0 : Math.max(0, spanMin(r) - (r.break_minutes || 0))), 0))
  if (label === 'Hours') return <span title="Time past shifts with no overtime allowed is not counted">{minCell(rows.reduce((n, r) => n + paidMin(r), 0))}</span>
  if (HOUR_TOTALS[label]) return hoursCell(total(rows, HOUR_TOTALS[label]))
  if (label === 'Break') {
    const mins = total(rows, 'break_minutes')
    return mins ? <span className="block leading-tight">{hrMin(mins).map((part) => <span key={part} className="block whitespace-nowrap">{part}</span>)}</span> : ''
  }
  if (label !== 'Short by') return ''
  const days = new Set(rows.filter((r) => shortMin(r)).map((r) => r.date)).size
  return days ? <span className="text-red-600">{days} {days === 1 ? 'day' : 'days'}</span> : ''
}

function lateSummary({ changed, skipped, check, totals: { before, after } }, showMoney) {
  const list = (dates) => dates.map(short).join(', ')
  return [
    `${changed.length} day(s) will change: ${list(changed.map((d) => d.date))}.`,
    `Penalty hours (cuts pay): ${clockHours(before.penalty_hours)} → ${clockHours(after.penalty_hours)}.`,
    showMoney && `Late fine (cuts pay): ${formatCurrency(before.late_amount)} → ${formatCurrency(after.late_amount)}.`,
    `Late cut hours (record only, pay unchanged): ${clockHours(before.late_hours)} → ${clockHours(after.late_hours)}.`,
    `Hours counted (check-in to system check-out): ${clockHours(before.hours)} → ${clockHours(after.hours)}.`,
    `Overtime hours: ${clockHours(before.overtime_hours)} → ${clockHours(after.overtime_hours)}.`,
    showMoney && `Shift completion fine (cuts pay): ${formatCurrency(before.short_amount)} → ${formatCurrency(after.short_amount)}.`,
    `Shift completion hours (cut pay): ${clockHours(before.short_hours)} → ${clockHours(after.short_hours)}.`,
    `Half days: ${before.half_day} → ${after.half_day}.`,
    check.length && `Over 3 hours late, maybe a missed punch: ${list(check)}. Cancel and fix those dates first if wrong.`,
    skipped.length && `Left as they are: ${skipped.map((d) => `${short(d.date)} (${d.reason})`).join(', ')}.`,
  ].filter(Boolean).join('\n')
}

/** Default hours a day and days counted for this cycle; required = hours x days. The hourly pay is worked out from these. */
function WorkingHours({ row, employeeId, data, rows, onSaved }) {
  const [hours, setHours] = useState('')
  useEffect(() => { setHours(data.default_working_hours ?? '') }, [data.default_working_hours])
  const h = hours === '' ? null : Number(hours)
  const save = useMutation({
    mutationFn: () => {
      if (h != null && !(h > 0 && h <= 24)) throw new Error('Hours a day must be between 0 and 24.')
      return payrollService.saveWorkingHours(data.cycle.id, employeeId, { default_working_hours: h })
    },
    onSuccess: () => { toast.success('Working hours saved'); onSaved() },
    onError: (e) => toast.error(errText(e)),
  })
  // Late (penalty) hours for the cycle: worked out from the attendance, and can be set by hand. They come off the hours paid.
  const [lateText, setLateText] = useState('')
  useEffect(() => { setLateText(row?.penalty_hours ?? '') }, [row?.penalty_hours])
  const saveLate = useMutation({
    mutationFn: () => {
      const n = lateText === '' ? null : Number(lateText)
      if (n != null && !(n >= 0 && n <= 1000)) throw new Error('Late hours must be 0 or more.')
      return payrollService.saveLateHours(data.cycle.id, employeeId, n)
    },
    onSuccess: () => { toast.success('Late hours saved'); onSaved() },
    onError: (e) => toast.error(errText(e)),
  })
  const [shortText, setShortText] = useState('')
  useEffect(() => { setShortText(row?.short_hours ?? '') }, [row?.short_hours])
  const saveShort = useMutation({
    mutationFn: () => {
      const n = shortText === '' ? null : Number(shortText)
      if (n != null && !(n >= 0 && n <= 1000)) throw new Error('Short deduction hours must be 0 or more.')
      return payrollService.saveShortHours(data.cycle.id, employeeId, n)
    },
    onSuccess: () => { toast.success('Short deduction saved'); onSaved() },
    onError: (e) => toast.error(errText(e)),
  })
  const days = data.counted_days
  const required = h != null ? Math.round(h * days * 100) / 100 : null
  // The totals of the "Hours" and "Overtime" rows of the day grid below.
  const workedMin = rows.reduce((n, r) => n + paidMin(r), 0)
  const overtimeMin = rows.reduce((n, r) => n + overMin(r), 0)
  const notCountedMin = rows.reduce((n, r) => n + blockedMin(r), 0)
  return (
    <Section title="Working hours to complete" hint={`Hours a day is kept on the staff record. Days are the days counted for this cycle (${days}), the pay day set when the cycle was created. Required hours = hours a day x days. Actual hours and Overtime are the totals of the Hours and Overtime rows below; Worked is the actual hours less late and short hours.`}>
      <div className="flex flex-wrap items-end gap-3 rounded-lg border px-4 py-3">
        <label className="text-xs">Hours a day
          <Input type="number" min="0" max="24" step="0.25" className="mt-1 h-8 w-28" value={hours} onChange={(e) => setHours(e.target.value)} />
        </label>
        <Button type="button" size="sm" disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        {row && (
          <>
            <label className="text-xs" title={`Worked out from attendance: ${clockHours(row.penalty_hours_computed ?? 0)} h. Clear the box and save to go back to it.`}>Late hours
              <Input type="number" min="0" step="0.25" className="mt-1 h-8 w-28" value={lateText} placeholder={String(row.penalty_hours_computed ?? 0)} onChange={(e) => setLateText(e.target.value)} />
            </label>
            <Button type="button" size="sm" variant="outline" disabled={saveLate.isPending} onClick={() => saveLate.mutate()}>{saveLate.isPending ? 'Saving…' : 'Save late hours'}</Button>
            <label className="text-xs">Short deduction hours
              <Input type="number" min="0" step="0.25" className="mt-1 h-8 w-28" value={shortText} placeholder={String(row.short_hours_computed ?? 0)} onChange={(e) => setShortText(e.target.value)} />
            </label>
            <Button type="button" size="sm" variant="outline" disabled={saveShort.isPending} onClick={() => saveShort.mutate()}>{saveShort.isPending ? 'Saving…' : 'Save deduction'}</Button>
            {row.waived_hours > 0 && <p className="basis-full text-xs text-emerald-700">Worked {row.extra_days} more day{row.extra_days === 1 ? '' : 's'} than the {days} counted, so the {row.extra_days} highest penalty day{row.extra_days === 1 ? '' : 's'} ({clockHours(row.waived_hours)} h of late and short hours) {row.extra_days === 1 ? 'is' : 'are'} not cut from pay.</p>}
          </>
        )}
        <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-8">
          <Mini label={`Required (${days} days)`} value={required == null ? '—' : clockHours(required)} />
          <Mini label="Hours to system check-out" value={clockHours(workedMin / 60)} />
          <Mini label="Overtime" value={clockHours(overtimeMin / 60)} tone="text-emerald-700" />
          {notCountedMin > 0 && <Mini label="OT not allowed (not counted)" value={clockHours(notCountedMin / 60)} tone="text-red-600" />}
          <Mini label="Actual hours − OT" value={clockHours(Math.max(0, workedMin - overtimeMin) / 60)} />
          {row?.worked_hours != null && (
            <>
              <Mini label="Late + short hours" value={clockHours(row.fine_hours)} tone="text-red-600" />
              <Mini label="Worked (after late + short)" value={clockHours(row.worked_hours)} />
              <Mini label="Normal hours paid" value={clockHours(row.pay_hours)} />
              <Mini label="Overtime paid" value={clockHours(row.overtime_hours)} tone="text-emerald-700" />
            </>
          )}
        </div>
      </div>
    </Section>
  )
}

/** Previews what the shift late rules give for this cycle, and saves it only after a yes. */
function ApplyLateRules({ cycleId, employeeId, onSaved }) {
  const showMoney = useCanSeePayrollMoney()
  const run = useMutation({
    mutationFn: async () => {
      const preview = (await payrollService.lateRules(cycleId, employeeId, true)).data
      if (!preview.changed.length) {
        const left = preview.skipped.length ? ` ${preview.skipped.length} day(s) have no shift or punches to work from.` : ''
        toast.info(`Nothing to change.${left}`)
        return false
      }
      if (!(await confirmAction({ title: 'Apply shift rules?', description: <span className="block max-h-72 overflow-y-auto whitespace-pre-line">{lateSummary(preview, showMoney)}</span>, confirmLabel: 'Apply', variant: 'default' }))) return false
      await payrollService.lateRules(cycleId, employeeId, false)
      return true
    },
    onSuccess: (saved) => { if (saved) { toast.success('Shift rules applied'); onSaved() } },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <Button type="button" variant="outline" size="sm" disabled={run.isPending} onClick={() => run.mutate()}>
      {run.isPending ? 'Checking…' : 'Apply shift rules'}
    </Button>
  )
}

/** Previews re-filing overnight punches under the right shop day (branch hours), and saves only after a yes. */
function FixPunchDays({ cycleId, employeeId, onSaved }) {
  const run = useMutation({
    mutationFn: async () => {
      const preview = (await payrollService.punchDays(cycleId, employeeId, true)).data
      if (!preview.changed.length) {
        toast.info('No punches are on the wrong day.')
        return false
      }
      const f = (x) => (x ? `${x.check_in || '--:--'} to ${x.check_out || '--:--'}${x.hours == null ? '' : `, ${clockHours(x.hours)} h`}` : 'removed')
      const text = [
        `${preview.changed.length} punch(es) will move to the right day. Each day, before => after:`,
        ...preview.days.map((d) => `${short(d.date)}: ${f(d.before)} => ${f(d.after)}`),
      ].join('\n')
      if (!(await confirmAction({ title: 'Fix punch days?', description: <span className="block max-h-72 overflow-y-auto whitespace-pre-line">{text}</span>, confirmLabel: 'Fix', variant: 'default' }))) return false
      await payrollService.punchDays(cycleId, employeeId, false)
      return true
    },
    onSuccess: (saved) => { if (saved) { toast.success('Punch days fixed'); onSaved() } },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <Button type="button" variant="outline" size="sm" disabled={run.isPending} onClick={() => run.mutate()}>
      {run.isPending ? 'Checking…' : 'Fix punch days'}
    </Button>
  )
}

/** Previews giving missed punch-outs the last bill as check-out, and saves it only after a yes. */
function FillMissedCheckouts({ cycleId, employeeId, onSaved }) {
  const run = useMutation({
    mutationFn: async () => {
      const preview = (await payrollService.missedCheckouts(cycleId, employeeId, true)).data
      const left = preview.skipped.map((d) => `${short(d.date)} (${d.reason})`).join(', ')
      if (!preview.changed.length) {
        toast.info(left ? `Nothing to fill. Left blank: ${left}.` : 'No missed check-outs to fill.')
        return false
      }
      const text = [
        `${preview.changed.length} day(s) will get the last bill as check-out:`,
        ...preview.changed.map((d) => `${short(d.date)}: ${hhmm(d.check_out)}, ${clockHours(d.hours)} h`),
        left && `Left blank: ${left}.`,
      ].filter(Boolean).join('\n')
      if (!(await confirmAction({ title: 'Fill missed check-outs?', description: <span className="block max-h-72 overflow-y-auto whitespace-pre-line">{text}</span>, confirmLabel: 'Fill', variant: 'default' }))) return false
      await payrollService.missedCheckouts(cycleId, employeeId, false)
      return true
    },
    onSuccess: (saved) => { if (saved) { toast.success('Check-outs filled'); onSaved() } },
    onError: (e) => toast.error(errText(e)),
  })
  return (
    <Button type="button" variant="outline" size="sm" disabled={run.isPending} onClick={() => run.mutate()}>
      {run.isPending ? 'Checking…' : 'Fill missed check-outs'}
    </Button>
  )
}

/** The cycle as a grid, like the monthly register: a column per date, a row per figure. */
function DayGrid({ rows: allRows, lastBills = [], from, to, onEdit, onWork, shortHours, showMoney, mark = null }) {
  // `mark` = { from, to }: only these days count (totals, summary); the other days are shown dimmed.
  const inMark = (d) => !mark || (d >= mark.from && d <= mark.to)
  const rows = mark ? allRows.filter((r) => inMark(r.date)) : allRows
  const missedDay = (d) => Boolean(mark?.missed?.has(d))
  const dim = (d) => (!inMark(d) ? 'bg-slate-200/70 text-muted-foreground' : missedDay(d) ? 'bg-red-100' : '')
  const dayRows = showMoney ? DAY_ROWS : DAY_ROWS.filter(([label]) => !MONEY_ROWS.has(label))
  const billByDate = new Map(lastBills.map((b) => [b.date, b]))
  // Shown even on dates with no attendance: a bill there points to a missed punch.
  const billCell = (date) => {
    const b = billByDate.get(date)
    return b?.last_bill_at
      ? <button type="button" onClick={(e) => { e.stopPropagation(); onWork(date) }} title={`${b.bills} bill${b.bills === 1 ? '' : 's'}: click to see the day's work`} aria-label={`Day's work on ${day(date)}`} className="rounded px-0.5 tabular-nums text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{hhmm(b.last_bill_at)}</button>
      : ''
  }
  const columns = []
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10)
    const found = allRows.filter((r) => r.date === date)
    for (const [i, r] of (found.length ? found : [null]).entries()) columns.push({ key: `${date}-${i}`, date, r, first: i === 0, multi: found.length > 1, sunday: new Date(t).getUTCDay() === 0 })
  }
  const count = (kind) => rows.filter((r) => r.kind === kind).length
  const notes = rows.filter((r) => r.notes)
  const today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10) // shop (IST) date
  // A past date with no attendance record is shown as such; it may be a weekly off, so it is not called absent.
  const emptyCell = (label, date) => (label === 'Status' && date < today
    ? <span title="No attendance record for this date" className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${KIND_TONE.unmarked}`}>NR</span>
    : '')
  return (
    <div className="space-y-2">
      <p className="text-right text-xs text-muted-foreground">
        {clockHours(rows.reduce((n, r) => n + paidMin(r), 0) / 60)} h · Overtime {clockHours(rows.reduce((n, r) => n + overMin(r), 0) / 60)} h{rows.some((r) => blockedMin(r)) && <span className="text-red-600"> · OT not allowed {clockHours(rows.reduce((n, r) => n + blockedMin(r), 0) / 60)} h (not counted)</span>} · Penalty {clockHours(total(rows, 'penalty_hours'))} h{showMoney && ` · Short fine ${formatCurrency(total(rows, 'short_deduct_amount'))}`} · Late {rows.filter((r) => arrivalOf(r)?.kind === 'late').length} days{showMoney && ` · Late fine ${formatCurrency(total(rows, 'late_amount'))}`} · Missed punch-out {rows.filter((r) => r.missed_punch_out).length} · Present {count('present')} · Half {count('half_day')} · Absent {count('absent')} · Leave {count('leave')}
      </p>
      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full table-fixed border-collapse text-center text-[11px]" style={{ minWidth: 112 + 80 + columns.length * 52 }}>
          <thead>
            <tr className="border-b-2">
              <th className="sticky left-0 z-10 w-28 border-r-2 bg-card" />
              {columns.map((c) => {
                const d = new Date(`${c.date}T00:00:00Z`)
                return (
                  <th key={c.key} className={`p-0 font-semibold ${c.sunday ? 'bg-muted' : ''} ${dim(c.date)}`}>
                    <button type="button" disabled={!onEdit} onClick={() => onEdit(c)} title={c.r?.branch || undefined} aria-label={`Change attendance for ${day(c.date)}`} className="block w-full py-1 enabled:cursor-pointer enabled:hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      {d.getUTCDate()} {MONTHS[d.getUTCMonth()]}
                      <span className="block text-[9px] font-normal text-muted-foreground">{d.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' })}</span>
                      {!inMark(c.date) && <span className="block text-[8px] font-normal uppercase">not counted</span>}
                      {missedDay(c.date) && <span className="block text-[8px] font-bold uppercase text-red-600">missed</span>}
                      {c.multi && c.r?.branch && <span className="block truncate px-0.5 text-[9px] font-normal text-primary">{c.r.branch}</span>}
                    </button>
                  </th>
                )
              })}
              <th className="sticky right-0 z-10 w-20 bg-slate-100 py-1 font-semibold shadow-[inset_1px_0_0_0_#94a3b8]">Total</th>
            </tr>
          </thead>
          <tbody>
            {dayRows.map(([label, cell]) => (
              <tr key={label} className="group border-t">
                <th className="sticky left-0 z-10 border-r-2 bg-card px-2 py-2 text-right text-xs font-normal group-hover:bg-blue-100 group-hover:font-semibold">{label}</th>
                {columns.map((c) => <td key={c.key} onClick={onEdit && (() => onEdit(c))} className={`py-2 tabular-nums group-hover:bg-blue-100 ${dim(c.date)} ${DAY_TONE[c.r?.kind] || (c.sunday ? 'bg-muted' : '')} ${onEdit ? 'cursor-pointer hover:bg-primary/10' : ''}`}>{cell ? (c.r ? cell(c.r) : emptyCell(label, c.date)) : (c.first ? billCell(c.date) : '')}</td>)}
                <td className="sticky right-0 z-10 bg-slate-100 py-2 text-xs font-semibold tabular-nums group-hover:bg-blue-100 shadow-[inset_1px_0_0_0_#94a3b8]">{rowTotal(label, rows, shortHours)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul aria-label="Colour key" className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
        <li><span className="font-semibold text-emerald-700">+15m</span> early by</li>
        <li><span className="font-semibold text-red-600">-1h 20m</span> late by</li>
        <li><span className={`rounded px-1 font-semibold ${MISSED_TONE}`}>Missed</span> no punch-out</li>
        <li><span className="font-semibold text-red-600">1:00</span> overtime on a shift with no overtime allowed, not counted</li>
        <li><span className="font-bold text-red-600">A</span> absent</li>
        <li><span className={`rounded px-1 ${DAY_TONE.leave}`}>L</span> on leave</li>
        <li><span className={`rounded px-1 ${KIND_TONE.unmarked}`}>NR</span> no record</li>
      </ul>
      {notes.length > 0 && (
        <ul className="text-xs text-muted-foreground">
          {notes.map((r) => <li key={r.attendance_id}><span className="font-medium text-foreground">{day(r.date)}</span> · {r.notes}</li>)}
        </ul>
      )}
    </div>
  )
}

export default function EmployeePayrollView() {
  const { id: cycleId, employeeId } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  // Back goes to the page it came from (the cycle list on the same page number); a direct link falls back to the cycle.
  const goBack = () => (location.key !== 'default' ? navigate(-1) : navigate(`/payroll/cycle/${cycleId}`))
  const onChanged = () => qc.invalidateQueries({ queryKey: ['payroll-cycle', cycleId] })
  const { data, isLoading, error } = useQuery({ queryKey: ['payroll-employee', cycleId, employeeId], queryFn: () => payrollService.getEmployee(cycleId, employeeId).then((r) => r.data) })
  const qc = useQueryClient()
  const inc = data?.incentive
  // The person's own pay line comes with their view, so the whole cycle is not loaded to show one row.
  const row = data?.pay_row
  // Each day's punctuality reward, shown in the day grid under the first record of its date.
  const rows = useMemo(() => {
    const reward = new Map((data?.incentive?.punctuality_daily || []).map((p) => [p.date, p]))
    const seen = new Set()
    return (data?.days || []).map((r) => {
      if (seen.has(r.date)) return r
      seen.add(r.date)
      return reward.has(r.date) ? { ...r, punctuality: reward.get(r.date) } : r
    })
  }, [data])
  const [edit, setEdit] = useState(null)
  const [work, setWork] = useState(null)
  const showMoney = useCanSeePayrollMoney()
  const locked = data?.cycle.status === 'paid'
  const openDay = ({ date, r }) => setEdit(r ? { ...r, name: data.employee.name } : { employee_id: employeeId, name: data.employee.name, date, kind: 'unmarked' })
  const refresh = () => { qc.invalidateQueries({ queryKey: ['payroll-employee', cycleId, employeeId] }); onChanged?.() }

  if (data?.cycle.kind === 'bonus') {
    // The bonus also changes the net pay of the month it is added to.
    const must = data.pay_row?.must
    return (
      <>
        <BonusEmployeeView data={data} cycleId={cycleId} employeeId={employeeId} onBack={goBack}
          grid={must?.grid && <DayGrid showMoney={showMoney} shortHours={must.short_hours ?? 0} rows={must.grid.days || []} lastBills={must.grid.last_bills || []} from={data.cycle.period_start} to={data.cycle.period_end} mark={{ from: must.must_from, to: must.must_to, missed: new Set((must.days || []).filter((d) => d.missed).map((d) => d.date)) }} onWork={(date) => setWork(date)} />}
          onSaved={() => { refresh(); qc.invalidateQueries({ queryKey: ['payroll-cycle'] }); qc.invalidateQueries({ queryKey: ['payroll-employee'] }) }} />
        {work && <DayWorkDrawer employeeId={employeeId} name={data.employee.name} date={work} showMoney={showMoney} onClose={() => setWork(null)} />}
      </>
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3">
        <Button variant="ghost" size="icon" aria-label="Back to the pay cycle" onClick={goBack}><ArrowLeft className="h-4 w-4" /></Button>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{data ? data.employee.name : 'Employee'}{data?.employee.code ? <span className="ml-2 text-sm font-normal text-muted-foreground">{data.employee.code}</span> : null}</h1>
          {data && <p className="text-sm text-gray-500">{data.cycle.name} · {short(data.cycle.period_start)} to {short(data.cycle.period_end)}</p>}
        </div>
        {data && <div className="ml-auto"><StaffReportButton employeeId={employeeId} name={data.employee.name} from={data.cycle.period_start} to={data.cycle.period_end} /></div>}
      </div>

        {isLoading ? <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>
          : error ? <p role="alert" className="py-10 text-center text-sm text-destructive">{errText(error)}</p> : (
          <div className="space-y-6">
            {showMoney && row && <PaySummary row={row} />}
            <WorkingHours row={row} employeeId={employeeId} data={data} rows={rows} onSaved={() => { refresh(); qc.invalidateQueries({ queryKey: ['staff'] }) }} />
            <Section title="Attendance, day by day" hint={locked ? 'This cycle is paid, so attendance cannot be changed here.' : 'Shift, and when the person actually came and went. Click any date to change it.'}>
              {!locked && (
                <div className="flex flex-wrap justify-end gap-2">
                  <FixPunchDays cycleId={cycleId} employeeId={employeeId} onSaved={refresh} />
                  <FillMissedCheckouts cycleId={cycleId} employeeId={employeeId} onSaved={refresh} />
                  <ApplyLateRules cycleId={cycleId} employeeId={employeeId} onSaved={refresh} />
                </div>
              )}
              <DayGrid showMoney={showMoney} shortHours={row?.short_hours} rows={rows} lastBills={data.last_bills} from={data.cycle.period_start} to={data.cycle.period_end} onEdit={locked ? undefined : openDay} onWork={(date) => setWork(date)} />
            </Section>

            {showMoney && <>
            <Section title="Incentives and punctuality reward" hint={inc ? (inc.whole_month === false ? `Worked out only for the days of this cycle (${day(inc.from)} to ${day(inc.to)}): the services done and what they earned on those days. Target and monthly star bonuses belong to a whole month, so they are not included.` : `Worked out for ${MONTHS[inc.month - 1]} ${inc.year}, the month this cycle covers.`) : undefined}>
              {!inc ? <p className="text-sm text-muted-foreground">No incentive applies to this person.</p> : (
                <div className="space-y-3">
                  {inc.paid_out && <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">This month's incentive was already paid out from the incentives screen, so it is not added again here.</p>}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                    <Mini label="Incentive" value={formatCurrency(inc.incentive)} />
                    <Mini label="Punctuality reward" value={formatCurrency(inc.punctuality)} />
                    <Mini label="Star points" value={inc.total_stars} />
                    <Mini label="Services done" value={inc.service_count} />
                    <Mini label="Revenue credited" value={formatCurrency(inc.service_revenue)} />
                  </div>
                  {inc.punctuality_breakdown.length > 0 && (
                    <div className="overflow-x-auto rounded-lg border">
                      <Table>
                        <TableHeader><TableRow>{['Punctuality rule', 'Per day', 'Days', 'Total'].map((h, i) => <TableHead key={h} className={`text-xs uppercase ${i ? 'text-right' : ''}`}>{h}</TableHead>)}</TableRow></TableHeader>
                        <TableBody>
                          {inc.punctuality_breakdown.map((b, i) => (
                            <TableRow key={i}><TableCell>{b.label}</TableCell><TableCell className="text-right tabular-nums">{formatCurrency(b.amount)}</TableCell><TableCell className="text-right tabular-nums">{b.days}</TableCell><TableCell className="text-right tabular-nums font-medium">{formatCurrency(b.total)}</TableCell></TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                  {inc.daily_breakdown.length > 0 && (() => { const paidDays = inc.daily_breakdown.filter((d) => d.daily_incentive || d.daily_star_incentive); return (
                    <div className="overflow-x-auto rounded-lg border">
                      <Table>
                        <TableHeader className="sticky top-0 bg-card"><TableRow>{['Day', 'Earned', 'Stars', 'Daily incentive', 'Star incentive', 'Total'].map((h, i) => <TableHead key={h} className={`whitespace-nowrap text-xs uppercase ${i ? 'text-right' : ''}`}>{h}</TableHead>)}</TableRow></TableHeader>
                        <TableBody>
                          {paidDays.map((d) => (
                            <TableRow key={d.date}><TableCell className="whitespace-nowrap">{day(d.date)}</TableCell><TableCell className="text-right tabular-nums">{formatCurrency(d.earnings)}</TableCell><TableCell className="text-right tabular-nums">{d.stars}</TableCell><TableCell className="text-right tabular-nums">{d.daily_incentive ? formatCurrency(d.daily_incentive) : '-'}</TableCell><TableCell className="text-right tabular-nums">{d.daily_star_incentive ? formatCurrency(d.daily_star_incentive) : '-'}</TableCell><TableCell className="text-right font-medium tabular-nums">{formatCurrency((d.daily_incentive || 0) + (d.daily_star_incentive || 0))}</TableCell></TableRow>
                          ))}
                          <TableRow className="border-t-2 bg-muted/40 font-semibold">
                            <TableCell>Total</TableCell>
                            <TableCell className="text-right tabular-nums">{formatCurrency(paidDays.reduce((n, d) => n + d.earnings, 0))}</TableCell>
                            <TableCell className="text-right tabular-nums">{Math.round(paidDays.reduce((n, d) => n + d.stars, 0) * 100) / 100}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatCurrency(paidDays.reduce((n, d) => n + (d.daily_incentive || 0), 0))}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatCurrency(paidDays.reduce((n, d) => n + (d.daily_star_incentive || 0), 0))}</TableCell>
                            <TableCell className="text-right tabular-nums">{formatCurrency(paidDays.reduce((n, d) => n + (d.daily_incentive || 0) + (d.daily_star_incentive || 0), 0))}</TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </div>
                  ) })()}
                </div>
              )}
            </Section>

            <Section title="Expenses owed to this person" hint="Unpaid expenses added with this employee. Mark them paid from Expenses once settled.">
              {data.expenses.length === 0 ? <p className="text-sm text-muted-foreground">Nothing owed.</p> : (
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader><TableRow>{['Date', 'Category', 'Details', 'Amount'].map((h, i) => <TableHead key={h} className={`text-xs uppercase ${i === 3 ? 'text-right' : ''}`}>{h}</TableHead>)}</TableRow></TableHeader>
                    <TableBody>
                      {data.expenses.map((x) => (
                        <TableRow key={x.id}><TableCell className="whitespace-nowrap">{short(x.date)}</TableCell><TableCell>{x.category}</TableCell><TableCell className="text-muted-foreground">{x.description || '-'}</TableCell><TableCell className="text-right tabular-nums">{formatCurrency(x.amount)}</TableCell></TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </Section>

            <Section title="Advances" hint="Advances stay on record. Pick how much of each to take back from this salary.">
              <Advances cycleId={cycleId} employeeId={employeeId} advances={data.advances} locked={data.cycle.status === 'paid'} onSaved={refresh} />
            </Section>
            </>}
          </div>
        )}
      {work && <DayWorkDrawer employeeId={employeeId} name={data.employee.name} date={work} showMoney={showMoney} onClose={() => setWork(null)} />}
      {edit && <MarkDayDrawer target={edit} onClose={() => setEdit(null)} onSaved={refresh} />}
    </div>
  )
}

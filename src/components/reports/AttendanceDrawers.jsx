import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select-field'
import { attendanceService } from '@/services/attendance.service'
import { shiftService } from '@/services/shift.service'
import { reportsService } from '@/services/reports.service'
import { Empty } from './ReportKit'
import { clockHours } from '@/lib/attendanceGrid'

export const KIND_LABEL = { present: 'Present', half_day: 'Half day', leave: 'On leave', absent: 'Absent', unmarked: 'Not marked' }
export const KIND_TONE = {
  present: 'bg-emerald-100 text-emerald-800',
  half_day: 'bg-amber-100 text-amber-800',
  leave: 'bg-sky-100 text-sky-800',
  absent: 'bg-rose-100 text-rose-800',
  unmarked: 'bg-muted text-muted-foreground',
}
export const DRILL_TITLE = {
  present: 'Present days', late: 'Late days', half_day: 'Half days', leave: 'Days on leave', absent: 'Absent days', overtime: 'Overtime days',
}

/** "Morning 09:00-18:00", "09:00-20:00" or "Flexible" for the shift an attendance row belongs to. */
export const shiftLabel = (sh) => (sh ? [sh.name, sh.start && sh.end ? `${sh.start}-${sh.end}` : null].filter(Boolean).join(' ') : '')
const nextDate = (date) => new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)
/** A break time becomes a full date-time; a time earlier than the check-in belongs to the next day (night shift). */
const breakStamp = (date, checkIn, b) => {
  const next = (t) => `${nextDate(date)}T${t}`
  const at = (t) => (checkIn && t < checkIn ? next(t) : `${date}T${t}`)
  const start = at(b.start)
  const end = at(b.end)
  return { start, end: end <= start ? next(b.end) : end }
}
export const hhmm = (iso) => (iso ? String(iso).slice(11, 16) : '')
const longDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

export function KindBadge({ row }) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${KIND_TONE[row.kind]}`}>{KIND_LABEL[row.kind] || row.kind}</span>
      {row.late && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[11px] font-semibold text-orange-800">Late</span>}
      {row.overtime && <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800">Overtime</span>}
    </span>
  )
}

/**
 * Right-hand panel shell: slides in over a fading backdrop, and slides out again on close
 * (Esc, backdrop, X, or closeRef.current() from the caller). Honours reduced-motion.
 */
const DRAWER_MS = 250
export function Drawer({ title, subtitle, onClose, children, footer, width = 'max-w-md', z = 'z-50', closeRef }) {
  const [shown, setShown] = useState(false)
  const leaving = useRef(false)

  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
    return () => cancelAnimationFrame(id)
  }, [])

  const close = useCallback(() => {
    if (leaving.current) return
    leaving.current = true
    setShown(false)
    setTimeout(onClose, DRAWER_MS)
  }, [onClose])
  if (closeRef) closeRef.current = close

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); close() } }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [close])

  // Rendered on <body>: inside the page layout a fixed panel is cropped by the scrolling content area.
  return createPortal(
    <div className={`fixed inset-0 ${z} flex justify-end`}>
      <div className={`absolute inset-0 bg-black/40 transition-opacity motion-reduce:transition-none ${shown ? 'opacity-100 ease-out' : 'opacity-0 ease-in'}`} style={{ transitionDuration: `${DRAWER_MS}ms` }} onClick={close} aria-hidden />
      <aside
        role="dialog"
        aria-label={title}
        style={{ transitionDuration: `${DRAWER_MS}ms` }}
        className={`relative flex h-dvh max-h-full w-full ${width} flex-col bg-card shadow-xl transition-transform motion-reduce:transition-none ${shown ? 'translate-x-0 ease-out' : 'translate-x-full ease-in'}`}
      >
        <header className="flex items-start justify-between border-b px-5 py-4">
          <div>
            <h2 className="text-base font-semibold">{title}</h2>
            {subtitle && <p className="text-[13px] text-muted-foreground">{subtitle}</p>}
          </div>
          <Button variant="ghost" size="icon" onClick={close} aria-label="Close"><X className="h-4 w-4" /></Button>
        </header>
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <footer className="border-t px-5 py-3">{footer}</footer>}
      </aside>
    </div>,
    document.body,
  )
}

const CHOICES = [
  { value: 'present', label: 'Present' },
  { value: 'absent', label: 'Absent' },
  { value: 'leave', label: 'On leave' },
]

/**
 * Correct one person's day. target: a row of the attendance reports.
 * Late, half day and overtime are not picked here: the shift rules work them out from the times.
 */
export function MarkDayDrawer({ target, onClose, onSaved }) {
  const qc = useQueryClient()
  const unmarked = target.kind === 'unmarked'
  const start = unmarked ? 'keep' : ['absent', 'leave'].includes(target.kind) ? target.kind : 'present'
  const [choice, setChoice] = useState(start)
  const currentShift = target.planned_shift?.shift_id || ''
  const [shiftId, setShiftId] = useState(currentShift)
  const { data: shiftList } = useQuery({ queryKey: ['shifts', 'active'], queryFn: () => shiftService.getShifts({ is_active: 'true' }).then((r) => r.data || []), staleTime: 60000 })
  const shiftChanged = shiftId !== currentShift
  const [adding, setAdding] = useState(false)
  const [newShift, setNewShift] = useState({ name: '', start: '09:00', end: '18:00' })
  const createShift = useMutation({
    mutationFn: () => shiftService.createShift({ name: newShift.name.trim(), start_time: newShift.start, end_time: newShift.end }).then((r) => r.data),
    onSuccess: (s) => {
      qc.invalidateQueries({ queryKey: ['shifts'] })
      setShiftId(s.id)
      setAdding(false)
      setNewShift({ name: '', start: '09:00', end: '18:00' })
      toast.success(`Shift "${s.name}" created`)
    },
    onError: (e) => toast.error(e?.response?.data?.error?.message || e?.response?.data?.message || 'Could not create the shift'),
  })
  const startIn = hhmm(target.check_in)
  const startOut = hhmm(target.check_out)
  const [checkIn, setCheckIn] = useState(startIn)
  const [checkOut, setCheckOut] = useState(startOut)
  // A check-out earlier on the clock than the check-in happened after midnight: it stays on this day's row.
  const nextDay = Boolean(checkIn && checkOut && checkOut < checkIn)
  const [reason, setReason] = useState('')
  const { data: lastBill } = useQuery({
    queryKey: ['hub-attendance', 'last-bill', target.employee_id, target.date, target.branch_id || ''],
    queryFn: () => reportsService.hubAttendanceLastBill({ employee_id: target.employee_id, date: target.date, branch_id: target.branch_id || undefined }).then((r) => r.data),
    staleTime: 60000,
  })
  // Breaks: null until loaded; edited as a list of {start,end} HH:MM and only sent when changed.
  const [breaks, setBreaks] = useState(null)
  const [breaksTouched, setBreaksTouched] = useState(false)
  useEffect(() => {
    if (!target.attendance_id) { setBreaks([]); return }
    let live = true
    attendanceService.getDayBreaks(target.attendance_id)
      .then((r) => { if (live) setBreaks((r.data || []).filter((b) => b.end).map((b) => ({ start: hhmm(b.start), end: hhmm(b.end), log: b }))) })
      .catch(() => { if (live) setBreaks([]) })
    return () => { live = false }
  }, [target.attendance_id])
  const editBreak = (i, patch) => { setBreaksTouched(true); setBreaks((l) => l.map((b, k) => (k === i ? { ...b, ...patch } : b))) }
  const currentExtra = String(target.manual_extend_hours || 0)
  const [extra, setExtra] = useState(currentExtra)
  const [error, setError] = useState('')
  const closeRef = useRef(null)

  const save = useMutation({
    mutationFn: () => {
      if (choice === 'present' && checkIn && checkOut && checkOut === checkIn) throw new Error('Check-out cannot be the same time as check-in.')
      if (choice === 'present' && !(Number(extra || 0) >= 0 && Number(extra || 0) <= 12)) throw new Error('Extra shift hours must be between 0 and 12.')
      return attendanceService.markDay({
        employee_id: target.employee_id,
        attendance_date: target.date,
        branch_id: target.branch_id || undefined,
        mode: choice,
        ...(shiftChanged ? { shift_id: shiftId || null } : {}),
        ...(choice === 'present' && Number(extra || 0) !== Number(currentExtra) ? { extend_hours: Number(extra || 0) } : {}),
        ...(choice === 'present' && breaksTouched && breaks ? { breaks: breaks.filter((b) => b.start && b.end).map((b) => breakStamp(target.date, checkIn, b)) } : {}),
        // Only a time that was changed is sent. A check-out the system filled in (a missed punch-out) must not
        // turn into a real punch just because something else was saved; it keeps following the last bill rule.
        ...(choice === 'present' ? {
          check_in: checkIn && checkIn !== startIn ? `${target.date}T${checkIn}` : undefined,
          check_out: checkOut && checkOut !== startOut ? `${nextDay ? nextDate(target.date) : target.date}T${checkOut}` : undefined,
        } : {}),
        ...(choice !== 'present' && reason.trim() ? { reason: reason.trim() } : {}),
      })
    },
    onSuccess: () => {
      toast.success(choice === 'keep' ? `${target.name}: shift updated for ${target.date}` : `${target.name}: ${choice === 'leave' ? 'on leave' : choice} on ${target.date}`)
      qc.invalidateQueries({ queryKey: ['hub-attendance'] })
      qc.invalidateQueries({ queryKey: ['hub-staff-detail'] })
      onSaved?.()
      closeRef.current?.()
    },
    onError: (e) => setError(e?.response?.data?.error?.message || e?.response?.data?.message || e.message || 'Could not save.'),
  })

  return (
    <Drawer
      title="Correct attendance"
      subtitle={`${target.name} · ${longDate(target.date)}${target.branch ? ` · ${target.branch}` : ''}`}
      onClose={onClose}
      closeRef={closeRef}
      z="z-[60]"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => closeRef.current?.()} disabled={save.isPending}>Cancel</Button>
          <Button onClick={() => { setError(''); save.mutate() }} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
        </div>
      }
    >
      <div className="space-y-5 px-5 py-4">
        <div className="rounded-lg border bg-muted/40 px-3 py-2 text-[13px]">
          Now: <KindBadge row={target} />
          {target.check_in && <span className="ml-2 text-muted-foreground">{hhmm(target.check_in)} to {hhmm(target.check_out) || '—'}</span>}
          {target.hours > 0 && <p className="mt-1 text-[12px] text-muted-foreground">Worked {clockHours(target.hours)} h after breaks{target.break_minutes ? ` (${target.break_minutes} min break)` : ''}.</p>}
          {lastBill && (
            <p className="mt-1 text-[12px] text-muted-foreground">
              {lastBill.last_bill_at ? <>Last bill done at <span className="font-semibold text-foreground">{hhmm(lastBill.last_bill_at)}</span> · {lastBill.bills} bill{lastBill.bills === 1 ? '' : 's'} that day</> : 'No bills done by this person that day.'}
            </p>
          )}
          {target.auto && <p className="mt-1 text-[12px] text-muted-foreground">The system marked this day itself because nobody punched.</p>}
        </div>

        <div>
          <span className="mb-1 block text-xs font-medium text-muted-foreground">Mark as</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Mark as">
            {(unmarked ? [{ value: 'keep', label: 'Leave unmarked' }, ...CHOICES] : CHOICES).map((c) => (
              <button
                key={c.value}
                type="button"
                role="radio"
                aria-checked={choice === c.value}
                onClick={() => setChoice(c.value)}
                className={`rounded-full border px-3 py-1.5 text-[13px] font-medium transition ${choice === c.value ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted'}`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="md-shift" className="mb-1 block text-xs font-medium text-muted-foreground">Shift for this day</label>
          <SelectField
            id="md-shift"
            value={shiftId}
            onChange={(e) => (e.target.value === '__new__' ? setAdding(true) : (setAdding(false), setShiftId(e.target.value)))}
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
          >
            <option value="">Default hours{!currentShift && target.planned_shift ? ` (${shiftLabel(target.planned_shift)})` : ''}</option>
            {(shiftList || []).map((s) => <option key={s.id} value={s.id}>{s.name} {s.start_time}-{s.end_time}</option>)}
            <option value="__new__">+ Add new shift…</option>
          </SelectField>
          {adding && (
            <div className="mt-2 space-y-2 rounded-lg border bg-muted/30 p-3">
              <p className="text-xs font-semibold">New shift</p>
              <Input aria-label="Shift name" placeholder="Name, e.g. Evening" value={newShift.name} maxLength={100} onChange={(e) => setNewShift({ ...newShift, name: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <div><label htmlFor="ns-start" className="mb-1 block text-[11px] text-muted-foreground">Starts</label><Input id="ns-start" type="time" value={newShift.start} onChange={(e) => setNewShift({ ...newShift, start: e.target.value })} /></div>
                <div><label htmlFor="ns-end" className="mb-1 block text-[11px] text-muted-foreground">Ends</label><Input id="ns-end" type="time" value={newShift.end} onChange={(e) => setNewShift({ ...newShift, end: e.target.value })} /></div>
              </div>
              <p className="text-[11px] text-muted-foreground">Late rules can be added later on the Shift page.</p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setAdding(false)} disabled={createShift.isPending}>Cancel</Button>
                <Button type="button" size="sm" onClick={() => createShift.mutate()} disabled={createShift.isPending || !newShift.name.trim() || !newShift.start || !newShift.end}>{createShift.isPending ? 'Creating…' : 'Create shift'}</Button>
              </div>
            </div>
          )}
          {shiftChanged && <p className="mt-1 text-[12px] text-muted-foreground">Applies to this one day. Late rules and fines are recalculated from the new shift when the day has punches.</p>}
        </div>

        {choice === 'present' && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="md-in" className="mb-1 block text-xs font-medium text-muted-foreground">Check in</label>
              <Input id="md-in" type="time" value={checkIn} onChange={(e) => setCheckIn(e.target.value)} />
            </div>
            <div>
              <label htmlFor="md-out" className="mb-1 block text-xs font-medium text-muted-foreground">Check out</label>
              <Input id="md-out" type="time" value={checkOut} onChange={(e) => setCheckOut(e.target.value)} />
              {nextDay && <p role="status" className="mt-1 text-[11px] font-medium text-amber-700">Checks out on {longDate(nextDate(target.date))}</p>}
            </div>
            <div className="col-span-2">
              <label htmlFor="md-extra" className="mb-1 block text-xs font-medium text-muted-foreground">Extra shift hours (penalty)</label>
              <Input id="md-extra" type="number" inputMode="decimal" min="0" max="12" step="0.25" placeholder="0" value={extra === '0' ? '' : extra} onChange={(e) => setExtra(e.target.value)} />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Makes this day's shift longer, so work up to the new end is not overtime.
                {target.extend_hours > (target.manual_extend_hours || 0) ? ` The late rules already added ${clockHours(target.extend_hours - (target.manual_extend_hours || 0))} h.` : ''}
                {' '}Empty or 0 removes it.
              </p>
            </div>
            <div className="col-span-2">
              <div className="mb-1 flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground">Breaks{breaks && breaks.length ? ` (${breaks.length})` : ''}</span>
                <Button type="button" variant="ghost" size="sm" disabled={!breaks} onClick={() => { setBreaksTouched(true); setBreaks((l) => [...(l || []), { start: '', end: '' }]) }}>+ Add break</Button>
              </div>
              {breaks === null && <p className="text-[12px] text-muted-foreground">Loading…</p>}
              {breaks && breaks.length === 0 && <p className="text-[12px] text-muted-foreground">No breaks recorded. Break time is taken off the working hours.</p>}
              <div className="space-y-2">
                {(breaks || []).map((b, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input aria-label={`Break ${i + 1} start`} type="time" value={b.start} onChange={(e) => editBreak(i, { start: e.target.value })} />
                    <span className="text-xs text-muted-foreground">to</span>
                    <Input aria-label={`Break ${i + 1} end`} type="time" value={b.end} onChange={(e) => editBreak(i, { end: e.target.value })} />
                    <Button type="button" variant="ghost" size="icon" aria-label={`Remove break ${i + 1}`} onClick={() => { setBreaksTouched(true); setBreaks((l) => l.filter((_, k) => k !== i)) }}><X className="h-4 w-4" /></Button>
                  </div>
                ))}
                {!breaksTouched && (breaks || []).some((b) => b.log?.kind) && (
                  <ul className="space-y-0.5 rounded-md bg-gray-50 p-2 text-[11px] text-muted-foreground">
                    {breaks.filter((b) => b.log?.kind).map((b, i) => (
                      <li key={i}>
                        <span className="font-medium text-foreground">{b.log.type_name || (b.log.kind === 'internal' ? 'Internal break' : 'External break')}</span>
                        {` ${b.start}–${b.end} · took ${b.log.taken_minutes} min`}
                        {b.log.limit_minutes ? ` of ${b.log.limit_minutes} allowed` : ''}
                        {b.log.exceeded_by_minutes > 0 ? ` · ${b.log.exceeded_by_minutes} min over the limit` : ''}
                        {b.log.cut_minutes > 0 ? ` · ${b.log.cut_minutes} min cut (${b.log.consequence === 'cut_pay' ? 'pay cut only' : 'shift left incomplete'})` : ' · nothing cut'}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
            <p className="col-span-2 text-[12px] text-muted-foreground">
              Late, half day and overtime are worked out from these times and the shift rules, so they cannot be set by hand. Leave a time empty to keep what is there.
            </p>
          </div>
        )}
        {choice === 'keep' && <p className="text-[13px] text-muted-foreground">Nothing is recorded for this day. Only the shift above is saved.</p>}
        {choice === 'absent' && (
          <p className="text-[13px] text-muted-foreground">Counts as not worked. A day that already has punches cannot be marked absent; change its times or mark it on leave instead.</p>
        )}
        {choice === 'leave' && <p className="text-[13px] text-muted-foreground">Marks the day as leave. It is not counted as worked.</p>}
        {(choice === 'absent' || choice === 'leave') && (
          <div>
            <label htmlFor="md-reason" className="mb-1 block text-xs font-medium text-muted-foreground">Reason (optional)</label>
            <Input id="md-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} />
          </div>
        )}

        {error && <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
      </div>
    </Drawer>
  )
}

/** The days behind one number of the summary. Click a day to correct it. */
export function DaysDrawer({ employeeId, name, kind, from, to, branchId, onClose }) {
  const [edit, setEdit] = useState(null)
  const { data, isLoading, error } = useQuery({
    queryKey: ['hub-attendance', 'days', employeeId, kind, from, to, branchId],
    queryFn: () => reportsService.hubAttendanceDays({ employee_id: employeeId, kind, start_date: from, end_date: to, branch_id: branchId || undefined }).then((r) => r.data),
  })
  const days = data?.days || []
  const sum = (k) => Math.round(days.reduce((n, d) => n + (d[k] || 0), 0) * 100) / 100

  return (
    <>
      <Drawer
        title={DRILL_TITLE[kind] || 'Days'}
        subtitle={`${name} · ${from} to ${to}`}
        onClose={onClose}
        width="max-w-lg"
        z="z-50"
        footer={
          <div className="flex items-center justify-between text-[13px]">
            <span className="text-muted-foreground">{days.length} day{days.length === 1 ? '' : 's'}</span>
            {kind === 'late' && <span className="font-medium">Late penalty ₹{sum('late_amount')} · {clockHours(sum('late_hours'))} h off · +{clockHours(sum('penalty_hours'))} h shift</span>}
            {kind === 'overtime' && <span className="font-medium">Overtime {clockHours(sum('overtime_hours'))} h</span>}
            {!['late', 'overtime'].includes(kind) && <span className="text-muted-foreground">Click a day to correct it</span>}
          </div>
        }
      >
        {isLoading ? <p className="py-10 text-center text-sm text-muted-foreground">Loading…</p>
          : error ? <p role="alert" className="m-5 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">Could not load the days.</p>
          : days.length === 0 ? <Empty>No days.</Empty> : (
            <ul className="divide-y">
              {days.map((d) => (
                <li key={`${d.date}-${d.branch_id}`}>
                  <button type="button" onClick={() => setEdit({ ...d, name })} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none">
                    <div>
                      <p className="text-[13px] font-medium">{longDate(d.date)}</p>
                      <p className="text-[12px] text-muted-foreground">
                        {d.check_in ? `${hhmm(d.check_in)} to ${hhmm(d.check_out) || '—'} · ${clockHours(d.hours)} h` : 'No times'}
                        {d.overtime_hours > 0 ? ` · OT ${clockHours(d.overtime_hours)} h` : ''}
                        {d.late_amount > 0 ? ` · fine ₹${d.late_amount}` : ''}
                        {d.late_hours > 0 ? ` · ${clockHours(d.late_hours)} h off` : ''}
                      </p>
                      {(d.shift || d.planned_shift) && <p className="text-[12px] text-muted-foreground">Shift: {shiftLabel(d.shift || d.planned_shift)}{d.extend_hours > 0 ? ` (+${clockHours(d.extend_hours)} h)` : ''}</p>}
                      {d.total_hours != null && <p className="text-[12px] text-muted-foreground">Shift {clockHours(d.base_hours)} h{d.penalty_hours > 0 ? ` + ${clockHours(d.penalty_hours)} h penalty = ${clockHours(d.total_hours)} h` : ', no penalty'}</p>}
                    </div>
                    <KindBadge row={d} />
                  </button>
                </li>
              ))}
            </ul>
          )}
      </Drawer>
      {edit && <MarkDayDrawer target={edit} onClose={() => setEdit(null)} />}
    </>
  )
}

const PUNCH_LABEL = { in: 'In', out: 'Out', break_start: 'Break start', break_end: 'Break end' }

/** One person's day: the punches and every service they finished, grouped by bill. showMoney hides the amounts. */
export function DayWorkDrawer({ employeeId, name, date, branchId, showMoney = true, onClose }) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['hub-attendance', 'day-work', employeeId, date, branchId || ''],
    queryFn: () => reportsService.hubAttendanceDayWork({ employee_id: employeeId, date, branch_id: branchId || undefined }).then((r) => r.data),
    staleTime: 60000,
  })
  const bills = []
  for (const it of data?.items || []) {
    let b = bills.find((x) => x.bill_id === it.bill_id)
    if (!b) { b = { ...it, lines: [], total: 0 }; bills.push(b) }
    b.lines.push(it)
    b.total += it.amount
    if (it.at > b.at) b.at = it.at
  }
  const d = new Date(`${date}T00:00:00Z`)
  const title = `${name || data?.employee || ''} · ${d.getUTCDate()} ${d.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' })}`
  return (
    <Drawer title="Day's work" subtitle={title} onClose={onClose} width="max-w-lg">
      <div className="space-y-5 p-5 text-sm">
        {isLoading && <p className="text-muted-foreground">Loading…</p>}
        {error && <p role="alert" className="text-red-600">Could not load this day.</p>}
        {data && (
          <>
            <p className="text-muted-foreground">
              {data.items.length} service{data.items.length === 1 ? '' : 's'} on {data.bills} bill{data.bills === 1 ? '' : 's'}
              {showMoney && <> · <span className="font-semibold text-foreground">₹{Math.round(data.total).toLocaleString('en-IN')}</span></>}
            </p>
            <section aria-label="Punches">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Punches</h3>
              {data.punches.length === 0 ? <p className="text-muted-foreground">No punches this day.</p> : (
                <ul className="divide-y rounded-lg border">
                  {data.punches.map((p) => (
                    <li key={`${p.at}-${p.type}`} className="flex items-center justify-between gap-3 px-3 py-1.5">
                      <span className="tabular-nums font-medium">{hhmm(p.at)}</span>
                      <span>{PUNCH_LABEL[p.type] || p.type}</span>
                      <span className="truncate text-xs text-muted-foreground">{p.branch}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section aria-label="Bills">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Bills</h3>
              {bills.length === 0 ? <p className="text-muted-foreground">No bills done by this person that day.</p> : (
                <ul className="space-y-2">
                  {bills.map((b) => (
                    <li key={b.bill_id} className="rounded-lg border">
                      <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-1.5">
                        <Link to={`/bills/${b.bill_id}`} className="font-medium text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{b.bill_number}</Link>
                        <span className="tabular-nums text-xs text-muted-foreground">{hhmm(b.at)}</span>
                      </div>
                      <p className="px-3 pt-1.5 text-xs text-muted-foreground">{b.customer} · {b.branch.trim()}</p>
                      <ul className="px-3 pb-2 pt-1">
                        {b.lines.map((l) => (
                          <li key={l.item_id} className="flex justify-between gap-3 py-0.5">
                            <span>{l.service}{l.shared_with > 0 && <span className="text-xs text-muted-foreground"> · shared with {l.shared_with}</span>}</span>
                            {showMoney && <span className="tabular-nums">₹{Math.round(l.amount).toLocaleString('en-IN')}</span>}
                          </li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </Drawer>
  )
}

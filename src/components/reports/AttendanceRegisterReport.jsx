import { memo, useDeferredValue, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Printer } from 'lucide-react'
import { toast } from 'sonner'
import { reportsService } from '@/services/reports.service'
import { Button } from '@/components/ui/button'
import { Empty, Panel, ReportError, ReportLoading } from './ReportKit'
import { MarkDayDrawer } from './AttendanceDrawers'
import { clockHours } from '@/lib/attendanceGrid'

const DOW = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const monthTitle = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** What a day shows in the check-in / check-out rows. A worked day shows the times; leave and absent show a letter. */
function cellText(day, which) {
  if (!day.kind) return ''
  if (which === 'hours') return day.hours ? clockHours(day.hours) : ''
  if (day.kind === 'absent') return which === 'in' ? 'A' : ''
  if (day.kind === 'leave') return which === 'in' ? 'L' : ''
  return which === 'in' ? day.in || '' : day.out || ''
}

function printHtml({ data, people, branchName, perPage }) {
  const pages = []
  for (let i = 0; i < people.length; i += perPage) pages.push(people.slice(i, i + perPage))
  const head = (p) => `<div class="who"><b>${esc(p.name)}</b> <span>Biometric id : ${esc(p.biometric_id || '—')}</span>${p.employee_code ? `<span>Code : ${esc(p.employee_code)}</span>` : ''}<span class="tot">Present ${p.present} · Absent ${p.absent} · Leave ${p.leave}</span></div>`
  const table = (p) => {
    const th = p.days.map((d, i) => `<th class="${data.weekdays[i] === 0 ? 'sun' : ''}">${d.d}<small>${DOW[data.weekdays[i]]}</small></th>`).join('')
    const row = (label, which) => `<tr><th class="lab">${label}</th>${p.days.map((d, i) => `<td class="${data.weekdays[i] === 0 ? 'sun' : ''} ${d.kind === 'absent' ? 'abs' : ''}">${esc(cellText(d, which))}</td>`).join('')}</tr>`
    return `<table><thead><tr><th class="lab"></th>${th}</tr></thead><tbody>${row('Check in', 'in')}${row('Check out', 'out')}${row('Hours', 'hours')}</tbody></table>`
  }
  const body = pages.map((pg) => `<section class="page"><h1>Attendance register — ${esc(monthTitle(data.month))} <small>${esc(branchName || 'All branches')}</small></h1>${pg.map((p) => `<div class="block">${head(p)}${table(p)}</div>`).join('')}<p class="foot">Hours = time worked after breaks · A = absent · L = leave · blank = no record · shaded columns are Sundays</p></section>`).join('')
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Attendance register ${esc(data.month)}</title><style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 0; }
  .page { page-break-after: always; }
  .page:last-child { page-break-after: auto; }
  h1 { font-size: 13pt; margin: 0 0 6mm; border-bottom: 1.5px solid #111; padding-bottom: 2mm; }
  h1 small { font-weight: normal; font-size: 9pt; color: #444; margin-left: 8px; }
  .block { margin-bottom: 9mm; break-inside: avoid; }
  .who { font-size: 11pt; margin-bottom: 2mm; display: flex; gap: 14px; align-items: baseline; }
  .who span { font-size: 9.5pt; color: #333; }
  .who .tot { margin-left: auto; font-size: 8.5pt; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; border-top: 1.5px solid #111; border-bottom: 1.5px solid #111; }
  th, td { border: 0.5px solid #999; text-align: center; padding: 2.2mm 0; font-size: 7.5pt; }
  thead th { font-size: 8pt; border-bottom: 1.5px solid #111; padding: 1.2mm 0; }
  thead small { display: block; font-size: 5.5pt; font-weight: normal; color: #666; }
  th.lab { width: 17mm; text-align: right; padding-right: 2mm; font-weight: normal; font-size: 8.5pt; border-right: 1.5px solid #111; }
  .sun { background: #ececec; }
  .abs { color: #b00; font-weight: bold; }
  tbody td { height: 9mm; }
  .foot { font-size: 7.5pt; color: #555; margin: 2mm 0 0; }
  </style></head><body>${body}<script>window.onload=function(){window.print()}</script></body></html>`
}

/** One person's month. Memoised so opening a day (or typing in search) does not redraw every other person. */
const PersonBlock = memo(function PersonBlock({ p, weekdays, monthLabel }) {
  return (
    // content-visibility: the browser skips laying out and painting blocks that are off screen, so a long staff list stays fast.
    <div style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 150px' }}>
      <div className="mb-1 flex flex-wrap items-baseline gap-x-4 text-sm">
        <span className="font-semibold">{p.name}</span>
        <span className="text-muted-foreground">Biometric id : {p.biometric_id || '—'}</span>
        <span className="ml-auto text-xs text-muted-foreground">{clockHours(p.days.reduce((n, d) => n + (d.hours || 0), 0))} h · Present {p.present} · Absent {p.absent} · Leave {p.leave}</span>
      </div>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full min-w-[1400px] table-fixed border-collapse text-center text-[11px]">
          <thead>
            <tr className="border-b-2">
              <th className="w-20 border-r-2 px-2 py-1 text-right font-normal" />
              {p.days.map((d, i) => (
                <th key={d.d} className={`py-1 font-semibold ${weekdays[i] === 0 ? 'bg-muted' : ''}`}>{d.d}<div className="text-[9px] font-normal text-muted-foreground">{DOW[weekdays[i]]}</div></th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[['Check in', 'in'], ['Check out', 'out'], ['Hours', 'hours']].map(([label, which]) => (
              <tr key={which} className="border-t">
                <th className="border-r-2 px-2 py-2 text-right text-xs font-normal">{label}</th>
                {p.days.map((d, i) => (
                  <td key={d.d} className={`p-0 tabular-nums ${weekdays[i] === 0 ? 'bg-muted' : ''} ${d.kind === 'absent' ? 'font-bold text-rose-600' : ''}`}>
                    <button type="button" data-emp={p.employee_id} data-day={d.d} aria-label={`${p.name}, ${d.d} ${monthLabel}`} className="block w-full cursor-pointer py-2 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{cellText(d, which) || <span className="text-transparent">·</span>}</button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
})

/** Printable monthly register: one block per person, a column per date, check in and check out rows. */
export default function AttendanceRegisterReport({ to, branchId, branchName }) {
  const [month, setMonth] = useState(() => String(to || '').slice(0, 7))
  const [q, setQ] = useState('')
  const [perPage, setPerPage] = useState(2)
  const [edit, setEdit] = useState(null)
  const hovered = useRef(null)
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['hub-attendance', 'register', month, branchId],
    queryFn: () => reportsService.hubAttendanceRegister({ month, branch_id: branchId || undefined }).then((r) => r.data),
    enabled: /^\d{4}-\d{2}$/.test(month),
  })
  const qc = useQueryClient()
  const monthLabel = monthTitle(month)
  const dayArgs = (empId, d) => {
    const date = `${month}-${String(d).padStart(2, '0')}`
    return { date, daysParams: { employee_id: empId, start_date: date, end_date: date, branch_id: branchId || undefined } }
  }
  const daysQuery = (empId, d) => {
    const { date, daysParams } = dayArgs(empId, d)
    return { queryKey: ['hub-attendance', 'register-day', empId, date, branchId || ''], queryFn: () => reportsService.hubAttendanceDays(daysParams).then((r) => r.data), staleTime: 30000 }
  }
  // Warm what the panel needs as soon as the pointer is over a day, so the click opens at once.
  const onGridHover = (e) => {
    const b = e.target.closest?.('button[data-emp]')
    if (!b || b === hovered.current) return
    hovered.current = b
    const { date } = dayArgs(b.dataset.emp, b.dataset.day)
    qc.prefetchQuery(daysQuery(b.dataset.emp, b.dataset.day))
    qc.prefetchQuery({ queryKey: ['hub-attendance', 'last-bill', b.dataset.emp, date, ''], queryFn: () => reportsService.hubAttendanceLastBill({ employee_id: b.dataset.emp, date }).then((r) => r.data), staleTime: 60000 })
  }
  const onGridClick = async (e) => {
    const b = e.target.closest?.('button[data-emp]')
    if (!b) return
    const person = (data?.people || []).find((x) => x.employee_id === b.dataset.emp)
    if (!person) return
    const date = dayArgs(person.employee_id, b.dataset.day).date
    try {
      const r = await qc.fetchQuery(daysQuery(person.employee_id, b.dataset.day))
      const row = r?.days?.[0]
      setEdit(row ? { ...row, name: person.name } : { employee_id: person.employee_id, name: person.name, date, kind: 'unmarked', branch_id: branchId || undefined })
    } catch {
      toast.error('Could not open this day')
    }
  }
  const deferredQ = useDeferredValue(q) // typing in the search box stays responsive while the long list updates
  const people = useMemo(() => {
    const needle = deferredQ.trim().toLowerCase()
    const all = data?.people || []
    return needle ? all.filter((p) => `${p.name} ${p.employee_code || ''} ${p.biometric_id || ''}`.toLowerCase().includes(needle)) : all
  }, [data, deferredQ])

  const print = () => {
    const w = window.open('', '_blank')
    if (!w) { toast.error('Allow pop-ups to print'); return }
    w.document.write(printHtml({ data, people, branchName, perPage }))
    w.document.close()
  }

  return (
    <div className="space-y-4">
      <Panel
        title="Monthly attendance register"
        subtitle="Every date of the month with each person's check in and check out. Click any date to change the times, add breaks or mark leave. Print it on A4 landscape (choose 'Save as PDF' for a file)."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} aria-label="Month" className="h-8 rounded-md border bg-background px-2 text-xs" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, code, biometric id" aria-label="Search" className="h-8 w-52 rounded-md border bg-background px-2 text-xs" />
            <select value={perPage} onChange={(e) => setPerPage(Number(e.target.value))} aria-label="People per page" className="h-8 rounded-md border bg-background px-2 text-xs">
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n} per page</option>)}
            </select>
            <Button size="sm" onClick={print} disabled={!data || people.length === 0}><Printer className="mr-2 h-4 w-4" />Print</Button>
          </div>
        }
      >
        {isLoading ? <ReportLoading /> : error ? <ReportError error={error} retry={refetch} /> : people.length === 0 ? <Empty>No staff to show.</Empty> : (
          <div className="space-y-6" onClick={onGridClick} onMouseOver={onGridHover}>
            {people.map((p) => <PersonBlock key={p.employee_id} p={p} weekdays={data.weekdays} monthLabel={monthLabel} />)}
          </div>
        )}
      </Panel>
      {edit && <MarkDayDrawer target={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

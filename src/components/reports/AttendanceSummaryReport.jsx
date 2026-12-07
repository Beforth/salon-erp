import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { reportsService } from '@/services/reports.service'
import SearchBox from './SearchBox'
import { DataTable, Empty, ExportMenu, Kpi, Panel, ReportError, ReportLoading } from './ReportKit'
import { DaysDrawer } from './AttendanceDrawers'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { exportAttendanceGrid } from '@/lib/export-utils'
import { clockHours } from '@/lib/attendanceGrid'

/** A range, one line per person. Every number opens the days behind it. */
export default function AttendanceSummaryReport({ from, to, branchId }) {
  const [drill, setDrill] = useState(null)
  const [q, setQ] = useState('')
  const [gridBusy, setGridBusy] = useState(false)
  const downloadGrid = async () => {
    setGridBusy(true)
    try {
      const r = await reportsService.hubAttendanceGrid({ start_date: from, end_date: to, branch_id: branchId || undefined })
      if (!r.data?.rows?.length) toast.info('No punches in this period')
      else exportAttendanceGrid(r.data.rows, r.data.range.from, r.data.range.to, `attendance-grid-${from}-to-${to}`)
    } catch { toast.error('Could not export the grid') } finally { setGridBusy(false) }
  }
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['hub-attendance', 'summary', from, to, branchId],
    queryFn: () => reportsService.hubAttendanceSummary({ start_date: from, end_date: to, branch_id: branchId || undefined }).then((r) => r.data),
  })
  if (isLoading) return <ReportLoading />
  if (error) return <ReportError error={error} retry={refetch} />

  const t = data.totals
  const needle = q.trim().toLowerCase()
  const shown = needle ? data.rows.filter((r) => `${r.name} ${r.employee_code || ''}`.toLowerCase().includes(needle)) : data.rows
  const open = (row, kind) => setDrill({ employeeId: row.employee_id, name: row.name, kind })
  const cell = (kind, key, fmt = (v) => v) => (r) => (r[key]
    ? <button type="button" onClick={(e) => { e.stopPropagation(); open(r, kind) }} className="rounded px-1.5 font-semibold text-primary hover:bg-primary/10 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{fmt(r[key])}</button>
    : <span className="text-muted-foreground">—</span>)
  const exportRows = data.rows.map((r) => ({ name: r.name, shift: r.shifts.join(' / '), present: r.present, late: r.late, half_day: r.half_day, leave: r.leave, absent: r.absent, worked_hours: clockHours(r.hours), shift_hours_no_penalty: clockHours(r.base_hours), penalty_hours: clockHours(r.penalty_hours), shift_hours_with_penalty: clockHours(r.total_hours), overtime_hours: clockHours(r.overtime_hours), late_fine: r.late_amount, late_hours_off: clockHours(r.late_hours) }))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Kpi label="Staff" value={t.staff} />
        <Kpi label="Present days" value={t.present} />
        <Kpi label="Late days" value={t.late} />
        <Kpi label="Half days" value={t.half_day} />
        <Kpi label="Absent days" value={t.absent} tone={t.absent ? 'text-rose-600' : ''} />
        <Kpi label="Overtime hours" value={clockHours(t.overtime_hours)} />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Hours worked" value={clockHours(t.hours)} />
        <Kpi label="Shift hours, no penalty" value={clockHours(t.base_hours)} hint="length of the shifts worked" />
        <Kpi label="Penalty hours" value={clockHours(t.penalty_hours)} tone={t.penalty_hours ? 'text-orange-600' : ''} hint="added by late rules or by hand" />
        <Kpi label="Shift hours with penalty" value={clockHours(t.total_hours)} hint="shift hours + penalty hours" />
      </div>
      <Panel
        title="Attendance summary"
        subtitle="Click any number to see its days and correct them. Days the system closed because nobody punched count as absent."
        action={<div className="flex items-center gap-2"><SearchBox value={q} onChange={setQ} /><Button variant="outline" size="sm" onClick={downloadGrid} disabled={gridBusy}>{gridBusy ? 'Preparing…' : 'Export grid'}</Button><ExportMenu rows={exportRows} filename={`attendance-summary-${from}-to-${to}`} title={`Attendance summary ${from} to ${to}`} /></div>}
      >
        {data.rows.length === 0 ? <Empty>No staff for this branch.</Empty> : shown.length === 0 ? <Empty>No one matches "{q}".</Empty> : (
          <DataTable
            rows={shown}
            rowKey={(r) => r.employee_id}
            defaultSort={{ key: 'name', dir: 'asc' }}
            maxHeight="32rem"
            pageSize={50}
            columns={[
              { key: 'name', label: 'Employee', className: 'font-medium' },
              { key: 'shift', label: 'Shift', sortValue: (r) => r.shifts[0] || '', render: (r) => (r.shifts.length ? <span title={r.shifts.join('\n')}>{r.shifts[0]}{r.shifts.length > 1 && <span className="ml-1 text-xs text-muted-foreground">+{r.shifts.length - 1} more</span>}</span> : '—') },
              { key: 'present', label: 'Present', align: 'right', render: cell('present', 'present') },
              { key: 'late', label: 'Late', align: 'right', render: cell('late', 'late') },
              { key: 'half_day', label: 'Half day', align: 'right', render: cell('half_day', 'half_day') },
              { key: 'leave', label: 'Leave', align: 'right', render: cell('leave', 'leave') },
              { key: 'absent', label: 'Absent', align: 'right', render: cell('absent', 'absent') },
              { key: 'hours', label: 'Worked h', align: 'right', render: (r) => clockHours(r.hours) },
              { key: 'base_hours', label: 'Shift h', align: 'right', render: (r) => (r.base_hours ? clockHours(r.base_hours) : '—') },
              { key: 'penalty_hours', label: 'Penalty h', align: 'right', render: (r) => (r.penalty_hours ? <span className="font-semibold text-orange-600">+{clockHours(r.penalty_hours)}</span> : '—') },
              { key: 'total_hours', label: 'Shift + penalty h', align: 'right', render: (r) => (r.total_hours ? clockHours(r.total_hours) : '—') },
              { key: 'overtime_hours', label: 'Overtime h', align: 'right', render: cell('overtime', 'overtime_hours', clockHours) },
              { key: 'late_amount', label: 'Late fine', align: 'right', render: cell('late', 'late_amount', (v) => `₹${v}`) },
            ]}
          />
        )}
      </Panel>
      {drill && <DaysDrawer {...drill} from={from} to={to} branchId={branchId} onClose={() => setDrill(null)} />}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import { shiftService } from '@/services/shift.service'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { clockHours } from '@/lib/attendanceGrid'

const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const KIND = { present: 'Present', half_day: 'Half day', leave: 'Leave', absent: 'Absent', unmarked: '—' }
const KIND_CLS = { present: 'text-success', half_day: 'text-warning', leave: 'text-info', absent: 'text-destructive' }
const hhmm = (s) => (s ? s.slice(11, 16) : '—')
const dayLabel = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', weekday: 'short', timeZone: 'UTC' })

function shiftMonth(m, dir) {
  const [y, mo] = m.split('-').map(Number)
  const d = new Date(Date.UTC(y, mo - 1 + dir, 1))
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}
const monthTitle = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })

function Stat({ label, value, sub, tone }) {
  return (
    <div className="rounded-lg border bg-card px-3 py-2">
      <div className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</div>
      <div className={cn('text-lg font-semibold leading-tight', tone)}>{value}</div>
      {sub && <div className="text-[11px] text-muted-foreground">{sub}</div>}
    </div>
  )
}

/** One person's month, opened from the shift schedule: attendance, fines, salary structure, incentives. */
export default function EmployeeOverviewDialog({ open, onOpenChange, employeeId, name, month: initialMonth }) {
  const [month, setMonth] = useState(initialMonth)
  useEffect(() => { if (open) setMonth(initialMonth) }, [open, initialMonth])

  const { data, isLoading, isError } = useQuery({
    queryKey: ['employee-overview', employeeId, month],
    queryFn: () => shiftService.getEmployeeOverview(employeeId, month).then((r) => r.data),
    enabled: open && !!employeeId && !!month,
    placeholderData: (prev) => prev,
  })

  const a = data?.attendance
  const fines = data?.fines
  const salary = data?.salary
  const inc = data?.incentives

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[720px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center justify-between gap-2">
            <span>{data?.employee?.name || name}{data?.employee?.code && <span className="ml-2 text-sm font-normal text-muted-foreground">{data.employee.code}</span>}</span>
            <span className="inline-flex items-center gap-1 text-sm font-normal">
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMonth((m) => shiftMonth(m, -1))} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></Button>
              <span className="min-w-[110px] text-center">{month && monthTitle(month)}</span>
              <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setMonth((m) => shiftMonth(m, 1))} aria-label="Next month"><ChevronRight className="h-4 w-4" /></Button>
            </span>
          </DialogTitle>
          {data?.employee?.branch && <p className="text-xs text-muted-foreground">{data.employee.branch} · {data.employee.role}</p>}
        </DialogHeader>

        {isLoading && !data ? (
          <div className="grid place-items-center py-12"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : isError ? (
          <p className="py-8 text-center text-sm text-destructive">Could not load this employee.</p>
        ) : (
          <Tabs defaultValue="attendance" className="space-y-3">
            <TabsList className="flex w-full justify-start overflow-x-auto">
              <TabsTrigger value="attendance">Attendance</TabsTrigger>
              <TabsTrigger value="fines">Fines{fines?.total_amount > 0 ? ` · ${money(fines.total_amount)}` : ''}</TabsTrigger>
              {salary && <TabsTrigger value="salary">Salary</TabsTrigger>}
              {inc && <TabsTrigger value="incentives">Incentives</TabsTrigger>}
            </TabsList>

            <TabsContent value="attendance" className="space-y-3">
              {a ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Stat label="Present" value={a.present} sub={a.late ? `${a.late} late` : null} />
                  <Stat label="Half day" value={a.half_day} />
                  <Stat label="Leave / absent" value={`${a.leave} / ${a.absent}`} />
                  <Stat label="Hours" value={clockHours(a.hours)} sub={`planned ${clockHours(a.planned_hours)}`} />
                </div>
              ) : <p className="text-sm text-muted-foreground">No attendance this month.</p>}
              {data?.days?.length > 0 && (
                <div className="max-h-72 overflow-y-auto rounded-lg border">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-secondary text-left text-[11px] uppercase text-muted-foreground">
                      <tr><th className="px-3 py-1.5">Day</th><th className="px-3 py-1.5">Shift</th><th className="px-3 py-1.5">In</th><th className="px-3 py-1.5">Out</th><th className="px-3 py-1.5 text-right">Hrs</th><th className="px-3 py-1.5">Status</th></tr>
                    </thead>
                    <tbody>
                      {data.days.map((d) => (
                        <tr key={d.date} className="border-t">
                          <td className="px-3 py-1.5 whitespace-nowrap">{dayLabel(d.date)}</td>
                          <td className="px-3 py-1.5 text-xs text-muted-foreground">{d.shift ? `${d.shift} ${d.shift_time}` : '—'}</td>
                          <td className={cn('px-3 py-1.5', d.late && 'text-warning')}>{hhmm(d.check_in)}</td>
                          <td className="px-3 py-1.5">{hhmm(d.check_out)}</td>
                          <td className="px-3 py-1.5 text-right">{d.hours ? clockHours(d.hours) : '—'}</td>
                          <td className={cn('px-3 py-1.5 font-medium', KIND_CLS[d.kind])}>{KIND[d.kind] || d.kind}{d.late && ' · late'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="fines" className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                <Stat label="Late fines" value={money(fines?.total_amount)} tone={fines?.total_amount > 0 ? 'text-destructive' : undefined} />
                <Stat label="Late hours cut" value={clockHours(fines?.total_hours)} />
                <Stat label="Penalty hours" value={clockHours(fines?.penalty_hours)} />
              </div>
              {fines?.days?.length ? (
                <div className="rounded-lg border">
                  {fines.days.map((f) => (
                    <div key={f.date} className="flex items-center justify-between gap-3 border-b px-3 py-1.5 text-sm last:border-b-0">
                      <span>{dayLabel(f.date)} <span className="text-xs text-muted-foreground">{f.shift} · in {hhmm(f.check_in)}</span></span>
                      <span className="text-xs">{f.late_hours ? `${clockHours(f.late_hours)} h` : ''}{f.late_hours && f.late_amount ? ' · ' : ''}{f.late_amount ? money(f.late_amount) : ''}</span>
                    </div>
                  ))}
                </div>
              ) : <p className="text-sm text-muted-foreground">No late fines this month.</p>}
            </TabsContent>

            {salary && (
              <TabsContent value="salary" className="space-y-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Stat label="Monthly salary" value={salary.base_salary == null ? 'Not set' : money(salary.base_salary)} />
                  <Stat label="Shift hours" value={clockHours(salary.planned_hours)} sub="this month" />
                  <Stat label="Hourly rate" value={salary.hourly_rate == null ? '—' : money(salary.hourly_rate)} sub="salary ÷ shift hours" />
                  <Stat label="Overtime extra" value={salary.overtime_extra_percent == null ? '—' : `${salary.overtime_extra_percent}%`} sub="payroll default" />
                </div>
                <p className="text-xs text-muted-foreground">Pay = hourly rate × hours earned (hours worked minus penalty hours), plus overtime, incentives and unpaid expenses, minus fines and advances. The exact figure is in the payroll cycle.</p>
              </TabsContent>
            )}

            {inc && (
              <TabsContent value="incentives" className="space-y-3">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Stat label="Monthly incentive" value={money(inc.monthly_amount)} sub={`${inc.service_count} services`} />
                  <Stat label="Punctuality" value={money(inc.punctuality_amount)} />
                  <Stat label="Female incentive" value={money(inc.female_incentive)} />
                  <Stat label="Total" value={money(inc.total)} sub={inc.paid_out ? 'paid out' : 'not paid out yet'} />
                </div>
                {inc.punctuality_breakdown?.length > 0 && (
                  <div className="rounded-lg border">
                    {inc.punctuality_breakdown.map((p, i) => (
                      <div key={i} className="flex justify-between border-b px-3 py-1.5 text-sm last:border-b-0">
                        <span>{p.label || (p.arrival_time ? `Arrive by ${p.arrival_time}` : p.minutes_early != null ? `${p.minutes_early} min early` : 'Punctuality')}</span>
                        <span className="text-xs text-muted-foreground">{p.days != null ? `${p.days} day(s)` : ''}{p.total != null ? ` · ${money(p.total)}` : ''}</span>
                      </div>
                    ))}
                  </div>
                )}
              </TabsContent>
            )}
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  )
}

import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { BarChart3, Loader2, Star } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Drawer } from '@/components/reports/AttendanceDrawers'
import { reportsService } from '@/services/reports.service'
import { formatCurrency } from '@/lib/utils'
import { useCanSeePayrollMoney } from '@/lib/permissions'

const dayText = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'UTC' })
const shortDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })

function Tile({ label, value, tone = '' }) {
  return (
    <div className="rounded-lg border bg-card px-3 py-2">
      <p className={`text-base font-semibold tabular-nums ${tone}`}>{value}</p>
      <p className="text-[11px] text-muted-foreground">{label}</p>
    </div>
  )
}

function ReportBody({ employeeId, from, to }) {
  const showMoney = useCanSeePayrollMoney()
  const { data, isLoading, error } = useQuery({
    queryKey: ['payroll-staff-report', employeeId, from, to],
    queryFn: () => reportsService.getEmployeePerformance({ start_date: from, end_date: to, employee_id: employeeId, include_services: true, page: 1, page_size: 1 }),
    staleTime: 60000,
  })
  if (isLoading) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
  if (error) return <p role="alert" className="py-10 text-center text-sm text-destructive">Could not load the report.</p>
  const e = data?.data?.employees?.find((x) => x.employee_id === employeeId) || data?.data?.employees?.[0]
  if (!e) return <p className="py-10 text-center text-sm text-muted-foreground">No work recorded for these dates.</p>
  const days = e.daily_breakdown || []
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Tile label="Services" value={e.services_completed ?? 0} />
        <Tile label="Stars" value={<span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 fill-yellow-500 text-yellow-500" />{e.star_points ?? 0}</span>} />
        <Tile label="Stars a day on average" value={e.daily_avg_stars ?? 0} />
        {showMoney && <>
          <Tile label="Service earnings" value={formatCurrency((e.revenue_generated || 0) - (e.product_incentives || 0))} />
          <Tile label="Product sales" value={formatCurrency(e.product_sales || 0)} />
          <Tile label="Product incentives" value={formatCurrency(e.product_incentives || 0)} tone="text-emerald-700" />
        </>}
      </div>
      {days.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No services in these dates.</p> : (
        <div className="space-y-3">
          {days.map((d) => (
            <div key={d.date} className="rounded-lg border">
              <div className="flex items-center justify-between gap-2 border-b bg-muted/40 px-3 py-1.5 text-xs">
                <span className="font-semibold">{dayText(d.date)}</span>
                <span className="flex items-center gap-3 tabular-nums text-muted-foreground">
                  <span>{d.services_count} service{d.services_count === 1 ? '' : 's'}</span>
                  <span className="inline-flex items-center gap-0.5"><Star className="h-3 w-3 fill-yellow-500 text-yellow-500" />{d.stars}</span>
                  {showMoney && <span className="font-semibold text-foreground">{formatCurrency(d.earnings)}</span>}
                </span>
              </div>
              <ul className="divide-y">
                {(d.services || []).map((s, i) => (
                  <li key={i} className="flex items-baseline gap-3 px-3 py-1.5 text-sm">
                    <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">{s.time || ''}</span>
                    <span className={`min-w-0 flex-1 truncate ${s.item_type === 'product' ? 'text-green-700' : ''}`}>
                      {s.bill_id ? <Link to={`/bills/${s.bill_id}`} className="hover:underline" title={s.bill_number ? `Bill ${s.bill_number}` : undefined}>{s.service_name}</Link> : s.service_name}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {s.item_type === 'product' ? (showMoney ? `${formatCurrency(s.sale_amount)} → ${formatCurrency(s.earnings)}` : 'Product') : s.contribution_type === 'full' ? 'Full' : `${s.contribution_percent}%`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

/** "Staff report" button: opens the person's services, stars and earnings for the dates of this pay cycle, as on the Staff Performance page. */
export default function StaffReportButton({ employeeId, name, from, to }) {
  const [open, setOpen] = useState(false)
  if (!employeeId || !from || !to) return null
  return (
    <>
      <Button size="sm" variant="outline" className="h-8" onClick={() => setOpen(true)}><BarChart3 className="mr-1.5 h-3.5 w-3.5" />Staff report</Button>
      {open && (
        <Drawer title={`${name || 'Staff'} · report`} subtitle={`${shortDate(from)} to ${shortDate(to)}`} width="max-w-2xl" onClose={() => setOpen(false)}>
          <ReportBody employeeId={employeeId} from={from} to={to} />
        </Drawer>
      )}
    </>
  )
}

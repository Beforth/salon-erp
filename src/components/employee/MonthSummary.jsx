import { BarChart2 } from 'lucide-react'
import SectionCard from './SectionCard'
import { useMyOverview } from '@/hooks/useEmployeeScreen'
import { formatDeduction } from '@/lib/attendanceDay'
import { formatWorkedHours } from '@/lib/utils'

/** This month's totals for the signed-in employee; nothing when the admin has turned it off. */
export default function MonthSummary() {
  const month = useMyOverview().data?.data?.month
  if (!month) return null
  const name = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' })
  const stats = [
    ['Days present', month.present + month.half_days, 'text-success'],
    ['Hours worked', formatWorkedHours(month.hours) || '0h', 'text-primary'],
    ['On leave', month.on_leave, 'text-warning'],
    ['Absent', month.absent, 'text-destructive'],
    ['Late penalty', formatDeduction(month.penalty_hours, month.penalty_amount) || '0', 'text-warning'],
    ['Late days', month.late_days, 'text-foreground'],
    ['Half days', month.half_days, 'text-foreground'],
  ]
  return (
    <SectionCard icon={BarChart2} title={`${name} summary`} subtitle="Monthly log">
      <div className="grid grid-cols-2 gap-3">
        {stats.map(([label, value, color]) => (
          <div key={label} className="rounded-xl border bg-background p-3 last:col-span-2">
            <p className={`text-2xl font-extrabold leading-none tabular-nums ${color}`}>{value}</p>
            <p className="mt-1.5 text-xs font-semibold text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
    </SectionCard>
  )
}

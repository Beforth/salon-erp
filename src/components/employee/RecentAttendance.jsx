import { CalendarDays, Loader2 } from 'lucide-react'
import SectionCard from './SectionCard'
import { useEmployeeScreen, useMyOverview } from '@/hooks/useEmployeeScreen'
import { cn, formatWorkedHours } from '@/lib/utils'

const STATUS = {
  present: ['Present', 'bg-success/10 text-success'],
  late: ['Late', 'bg-warning/10 text-warning'],
  half_day: ['Half day', 'bg-info/10 text-info'],
  absent: ['Absent', 'bg-destructive/10 text-destructive'],
  on_leave: ['On leave', 'bg-accent text-primary'],
}

// Stored times are shop wall-clock, so read the digits without any time zone conversion.
const time = (iso) => String(iso || '').match(/T(\d{2}:\d{2})/)?.[1] || '—'

/** Check-in and check-out for the earlier days the admin allows. */
export default function RecentAttendance({ className }) {
  const screen = useEmployeeScreen()
  const { data, isLoading, isError } = useMyOverview()
  if (!screen?.show_attendance_history) return null
  const history = data?.data?.history || []

  return (
    <SectionCard
      className={className}
      icon={CalendarDays}
      title="My attendance"
      subtitle={`Last ${screen.attendance_days} day(s) before today`}
    >
      {isLoading ? (
        <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
      ) : isError ? (
        <p className="py-6 text-center text-sm text-destructive">Could not load your attendance.</p>
      ) : (
        <ul className="divide-y">
          {history.map(({ date, record }) => {
            const day = new Date(`${date}T12:00:00`)
            const [label, tone] = STATUS[record?.status] || ['No record', 'bg-secondary text-muted-foreground']
            return (
              <li key={date} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                <div className="w-11 shrink-0 text-center leading-tight">
                  <span className="block text-lg font-bold text-foreground">{day.getDate()}</span>
                  <span className="block text-[10px] font-semibold uppercase text-muted-foreground">
                    {day.toLocaleDateString('en-IN', { weekday: 'short' })}
                  </span>
                </div>
                <div className="grid min-w-0 flex-1 grid-cols-3 gap-2 text-sm tabular-nums">
                  {[['In', time(record?.check_in)], ['Out', time(record?.check_out)], ['Worked', formatWorkedHours(record?.working_hours) || '—']].map(([k, v]) => (
                    <div key={k}>
                      <span className="block text-[10px] font-semibold uppercase text-muted-foreground">{k}</span>
                      <span className="block truncate font-semibold text-foreground">{v}</span>
                    </div>
                  ))}
                </div>
                <span className={cn('w-20 shrink-0 rounded-full py-1 text-center text-[11px] font-semibold', tone)}>{label}</span>
              </li>
            )
          })}
        </ul>
      )}
    </SectionCard>
  )
}

import { CalendarClock } from 'lucide-react'
import SectionCard from './SectionCard'
import { shortDate } from './format'

export default function UpcomingShifts({ shifts, className }) {
  if (!shifts) return null
  return (
    <SectionCard className={className} icon={CalendarClock} title="Upcoming shifts" subtitle="Next 7 days">
      <ul className="divide-y">
        {shifts.map((s) => (
          <li key={s.date} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
            <span className="text-sm font-semibold text-foreground">{shortDate(s.date)}</span>
            {s.state === 'shift' ? (
              <span className="truncate text-sm text-primary" title={s.name}>{s.start_time ? `Starts ${s.start_time}` : s.name}</span>
            ) : (
              <span className="text-sm text-muted-foreground">{s.state === 'leave' ? 'On leave' : 'Day off'}</span>
            )}
          </li>
        ))}
      </ul>
    </SectionCard>
  )
}

import { ReceiptText } from 'lucide-react'
import SectionCard from './SectionCard'
import { shortDate } from './format'
import { formatDeduction, formatRupees } from '@/lib/attendanceDay'

export default function Deductions({ fines, className }) {
  if (!fines) return null
  const total = fines.reduce((s, f) => s + (f.date.slice(0, 7) === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }).slice(0, 7) ? f.amount : 0), 0)
  return (
    <SectionCard
      className={className}
      icon={ReceiptText}
      title="Fines and late deductions"
      subtitle="This month and last month"
      aside={total > 0 && <span className="text-right text-xs text-muted-foreground"><b className="block text-base text-destructive">{formatRupees(total)}</b>this month</span>}
    >
      {!fines.length ? (
        <p className="py-6 text-center text-sm text-muted-foreground">No fines or deductions.</p>
      ) : (
        <ul className="max-h-64 divide-y overflow-y-auto">
          {fines.map((f, i) => (
            <li key={i} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{f.reason}</p>
                <p className="text-xs text-muted-foreground">{shortDate(f.date)}</p>
              </div>
              <span className="shrink-0 text-sm font-bold text-destructive">{formatDeduction(f.hours, f.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

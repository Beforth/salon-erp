import { useQuery } from '@tanstack/react-query'
import { ReceiptText } from 'lucide-react'
import SectionCard from './SectionCard'
import { shortDate } from './format'
import { myScreenService } from '@/services/myScreen.service'
import { formatCurrency } from '@/lib/utils'

const until = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function Line({ label, value, minus, strong }) {
  if (!value && !strong) return null
  return (
    <div className={`flex justify-between gap-3 py-1.5 text-sm ${strong ? 'border-t font-bold' : ''}`}>
      <span>{label}</span>
      <span className={`tabular-nums ${minus ? 'text-rose-600' : ''}`}>{minus ? '− ' : ''}{formatCurrency(value)}</span>
    </div>
  )
}

/** Payslips the admin is showing at the moment. */
export default function Payslips() {
  const { data, isLoading } = useQuery({ queryKey: ['my-payslips'], queryFn: myScreenService.getPayslips, refetchInterval: 60_000 })
  const slips = data?.data || []
  return (
    <SectionCard icon={ReceiptText} title="Payslip" subtitle="Shown for a limited time">
      {!slips.length && <p className="py-4 text-center text-sm text-muted-foreground">{isLoading ? 'Loading…' : 'No payslip to show right now.'}</p>}
      {slips.map((s) => (
        <div key={s.cycle_id} className="mb-4 last:mb-0">
          <p className="text-sm font-bold">{s.name} · {shortDate(s.period_start)} – {shortDate(s.period_end)}</p>
          <p className="mb-2 text-xs text-muted-foreground">Visible until {until(s.visible_until)} · {s.present} present, {s.half_day} half, {s.leave} leave, {s.absent} absent</p>
          <Line label="Base salary" value={s.base_salary} />
          <Line label="Salary for hours" value={s.salary_payable - s.overtime_pay} />
          <Line label="Overtime" value={s.overtime_pay} />
          <Line label="Incentive" value={s.incentive_amount} />
          <Line label="Punctuality reward" value={s.punctuality_amount} />
          <Line label="Bonus" value={s.bonus_amount} />
          <Line label="Expenses owed to you" value={s.expenses_due} />
          <Line label="Late fine" value={s.late_amount} minus />
          <Line label="Shift completion fine" value={s.short_amount} minus />
          {s.fines.map((f) => <Line key={f.id} label={`Fine: ${f.type} (${shortDate(f.date)})`} value={f.amount} minus />)}
          <Line label="Advance taken back" value={s.advance_deduction} minus />
          <Line label="Net salary" value={s.net_pay} strong />
        </div>
      ))}
    </SectionCard>
  )
}

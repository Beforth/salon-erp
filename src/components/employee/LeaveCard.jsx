import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CalendarOff, Plus } from 'lucide-react'
import SectionCard from './SectionCard'
import { apiError, shortDate } from './format'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { myScreenService } from '@/services/myScreen.service'
import { cn } from '@/lib/utils'

const TONE = { pending: 'bg-warning/10 text-warning', approved: 'bg-success/10 text-success', rejected: 'bg-destructive/10 text-destructive', cancelled: 'bg-secondary text-muted-foreground' }
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })
const EMPTY = { from: '', to: '', type: 'casual', reason: '' }

export default function LeaveCard({ leave, className }) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['my-summary'] })
  const apply = useMutation({
    mutationFn: myScreenService.applyLeave,
    onSuccess: () => { toast.success('Leave request sent'); setForm(EMPTY); setOpen(false); refresh() },
    onError: (err) => toast.error(apiError(err, 'Could not send the request')),
  })
  const cancel = useMutation({
    mutationFn: myScreenService.cancelLeave,
    onSuccess: () => { toast.success('Request cancelled'); refresh() },
    onError: (err) => { toast.error(apiError(err, 'Could not cancel')); refresh() },
  })
  if (!leave) return null
  const { balance, requests } = leave
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const monthName = new Date(`${balance.month}-01T12:00:00`).toLocaleDateString('en-IN', { month: 'long' })

  return (
    <SectionCard
      className={className}
      icon={CalendarOff}
      title="Leave"
      subtitle={`${balance.allowance} paid days in ${monthName}`}
      aside={<Button size="sm" variant="outline" onClick={() => setOpen((o) => !o)} aria-expanded={open}><Plus className="mr-1 h-4 w-4" />Apply</Button>}
    >
      <div className="grid grid-cols-3 gap-2 text-center">
        {[['Left', balance.remaining], ['Taken', balance.taken], ['Waiting', balance.pending]].map(([label, value]) => (
          <div key={label} className="rounded-xl border bg-background py-2">
            <p className="text-xl font-extrabold tabular-nums text-foreground">{value}</p>
            <p className="text-xs font-semibold text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
      {balance.unpaid > 0 && <p className="mt-2 text-xs text-warning">{balance.unpaid} day(s) this month are beyond your paid leave.</p>}

      {open && (
        <form className="mt-3 space-y-2 rounded-xl border bg-background p-3" onSubmit={(e) => { e.preventDefault(); apply.mutate(form) }}>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-xs font-semibold text-muted-foreground">From
              <Input type="date" required min={today()} value={form.from} onChange={(e) => setForm((f) => ({ ...f, from: e.target.value, to: f.to < e.target.value ? e.target.value : f.to }))} />
            </label>
            <label className="text-xs font-semibold text-muted-foreground">To
              <Input type="date" required min={form.from || today()} value={form.to} onChange={set('to')} />
            </label>
          </div>
          <select aria-label="Type of leave" className="h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.type} onChange={set('type')}>
            <option value="casual">Casual leave</option>
            <option value="sick">Sick leave</option>
          </select>
          <Input required maxLength={500} placeholder="Reason" aria-label="Reason" value={form.reason} onChange={set('reason')} />
          <Button type="submit" className="w-full" loading={apply.isPending}>Send request</Button>
        </form>
      )}

      <ul className="mt-3 max-h-60 divide-y overflow-y-auto">
        {requests.map((r) => (
          <li key={r.id} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-foreground">{shortDate(r.from)}{r.to !== r.from && ` – ${shortDate(r.to)}`} <span className="font-normal text-muted-foreground">· {r.days} day(s)</span></p>
              <p className="truncate text-xs text-muted-foreground">{r.review_notes || r.reason}</p>
            </div>
            {r.status === 'pending' && <button type="button" className="text-xs font-semibold text-muted-foreground underline" onClick={() => cancel.mutate(r.id)}>Cancel</button>}
            <span className={cn('rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize', TONE[r.status])}>{r.status}</span>
          </li>
        ))}
        {!requests.length && <li className="py-4 text-center text-sm text-muted-foreground">No leave requests yet.</li>}
      </ul>
    </SectionCard>
  )
}

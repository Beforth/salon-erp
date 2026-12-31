import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { HandCoins, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import SectionCard from './SectionCard'
import { apiError } from './format'
import { myScreenService } from '@/services/myScreen.service'
import { formatCurrency } from '@/lib/utils'

const TONE = { pending: 'bg-amber-100 text-amber-800', approved: 'bg-emerald-100 text-emerald-800', rejected: 'bg-rose-100 text-rose-800' }
const when = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/** Ask for money in advance, and see what happened to earlier requests. */
export default function AdvanceCard() {
  const queryClient = useQueryClient()
  const [amount, setAmount] = useState('')
  const [reason, setReason] = useState('')
  const { data } = useQuery({ queryKey: ['my-advances'], queryFn: myScreenService.getAdvances, refetchInterval: 60_000 })
  const send = useMutation({
    mutationFn: myScreenService.requestAdvance,
    onSuccess: () => { toast.success('Request sent'); setAmount(''); setReason(''); queryClient.invalidateQueries({ queryKey: ['my-advances'] }) },
    onError: (err) => toast.error(apiError(err, 'Could not send')),
  })
  const submit = (e) => {
    e.preventDefault()
    if (!(Number(amount) > 0)) return toast.error('Enter the amount')
    if (!reason.trim()) return toast.error('Enter the reason')
    send.mutate({ amount: Number(amount), reason: reason.trim() })
  }
  const rows = data?.data || []
  return (
    <SectionCard icon={HandCoins} title="Advance" subtitle="Ask for an advance">
      <form onSubmit={submit} className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="adv-amount">Amount (₹)</Label>
          <Input id="adv-amount" type="number" inputMode="decimal" min="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="adv-reason">Reason</Label>
          <Input id="adv-reason" maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <Button type="submit" disabled={send.isPending}>{send.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Send request</Button>
      </form>
      {rows.length > 0 && (
        <ul className="mt-4 divide-y border-t">
          {rows.map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-3 py-2.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold">{formatCurrency(r.amount)} · {r.reason}</p>
                <p className="text-xs text-muted-foreground">{when(r.created_at)}{r.review_notes ? ` · ${r.review_notes}` : ''}</p>
              </div>
              <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${TONE[r.status]}`}>{r.status}</span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

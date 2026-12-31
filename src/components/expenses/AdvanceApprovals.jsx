import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { SelectField } from '@/components/ui/select-field'
import { apiError } from '@/components/employee/format'
import { myScreenService } from '@/services/myScreen.service'
import { formatCurrency } from '@/lib/utils'
import { useCan } from '@/lib/permissions'

const when = (d) => new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const selectCls = 'h-9 rounded-md border px-2 text-sm'

function Request({ request, accounts }) {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState('cash')
  const [account, setAccount] = useState('')
  const [cash, setCash] = useState('') // the cash part when split between cash and UPI
  const review = useMutation({
    mutationFn: (data) => myScreenService.reviewAdvance(request.id, data),
    onSuccess: (_res, data) => { toast.success(data.approve ? 'Approved and added to expenses' : 'Rejected'); queryClient.invalidateQueries() },
    onError: (err) => { toast.error(apiError(err, 'Could not save')); queryClient.invalidateQueries({ queryKey: ['advance-requests'] }) },
  })
  const approve = () => {
    if (mode !== 'cash' && mode !== 'card' && mode !== 'online' && !account) return toast.error('Choose the UPI account')
    if (mode === 'split') {
      const part = Number(cash)
      const rest = Math.round((request.amount - part) * 100) / 100
      if (!(part > 0 && rest > 0)) return toast.error('Enter a cash part smaller than the amount')
      return review.mutate({ approve: true, payment_splits: [{ mode: 'cash', amount: part }, { mode: 'upi', amount: rest, upi_account_id: account }] })
    }
    review.mutate({ approve: true, payment_mode: mode, ...(mode === 'upi' ? { upi_account_id: account } : {}) })
  }
  return (
    <div className="flex flex-wrap items-center gap-2 py-3 first:pt-0">
      <div className="min-w-[220px] flex-1">
        <p className="text-sm font-semibold">{request.employee_name} · {formatCurrency(request.amount)}</p>
        <p className="text-xs text-muted-foreground">{request.reason} · {when(request.created_at)}</p>
      </div>
      <SelectField className={selectCls} aria-label="Paid by" value={mode} onChange={(e) => setMode(e.target.value)}>
        <option value="cash">Cash</option>
        <option value="upi">UPI</option>
        <option value="card">Card</option>
        <option value="online">Online</option>
        <option value="split">Cash + UPI</option>
      </SelectField>
      {mode === 'split' && <Input type="number" min="0" className="h-9 w-28" placeholder="Cash ₹" aria-label="Cash part" value={cash} onChange={(e) => setCash(e.target.value)} />}
      {(mode === 'upi' || mode === 'split') && (
        <SelectField className={selectCls} aria-label="UPI account" value={account} onChange={(e) => setAccount(e.target.value)}>
          <option value="">UPI account…</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </SelectField>
      )}
      <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => review.mutate({ approve: false })}>Reject</Button>
      <Button size="sm" disabled={review.isPending} onClick={approve}>Approve</Button>
    </div>
  )
}

/** Advances waiting for an answer; shows nothing when there are none. */
export default function AdvanceApprovals() {
  const allowed = useCan()('settings.manage')
  const { data } = useQuery({ queryKey: ['advance-requests'], queryFn: myScreenService.getAdvanceRequests, enabled: allowed, refetchInterval: 60_000 })
  const { data: accounts } = useQuery({ queryKey: ['advance-upi-accounts'], queryFn: myScreenService.getAdvanceUpiAccounts, enabled: allowed })
  const requests = data?.data || []
  if (!allowed || !requests.length) return null
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Advance requests ({requests.length})</CardTitle></CardHeader>
      <CardContent className="divide-y">
        {requests.map((r) => <Request key={r.id} request={r} accounts={accounts?.data || []} />)}
      </CardContent>
    </Card>
  )
}

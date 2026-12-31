import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { payrollService } from '@/services/payroll.service'

/** How long employees can see their payslip for this cycle. */
export default function ShowPayslips({ cycle }) {
  const queryClient = useQueryClient()
  const [days, setDays] = useState('3')
  const [hours, setHours] = useState('0')
  const until = cycle.payslip_visible_until && new Date(cycle.payslip_visible_until)
  const on = until && until > new Date()
  const save = useMutation({
    mutationFn: (total) => payrollService.showPayslips(cycle.id, total),
    onSuccess: (_res, total) => { toast.success(total ? 'Employees can see their payslips' : 'Payslips hidden'); queryClient.invalidateQueries({ queryKey: ['payroll-cycle', cycle.id] }) },
    onError: (e) => toast.error(e?.response?.data?.error?.message || 'Could not save'),
  })
  const show = () => {
    const total = (Number(days) || 0) * 24 + (Number(hours) || 0)
    if (!(total > 0)) return toast.error('Enter the days or hours')
    save.mutate(total)
  }
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-4 py-3 text-sm">
      <span className="font-semibold">Employee payslips</span>
      <span className="text-muted-foreground">{on ? `Visible until ${until.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : 'Hidden'}</span>
      <span className="ml-auto" />
      <Input type="number" min="0" className="h-8 w-20" aria-label="Days" value={days} onChange={(e) => setDays(e.target.value)} />days
      <Input type="number" min="0" max="23" className="h-8 w-20" aria-label="Hours" value={hours} onChange={(e) => setHours(e.target.value)} />hours
      <Button size="sm" disabled={save.isPending} onClick={show}>{on ? 'Change' : 'Show'}</Button>
      {on && <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => save.mutate(0)}>Hide now</Button>}
    </div>
  )
}

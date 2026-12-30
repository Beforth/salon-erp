import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { apiError, shortDate } from '@/components/employee/format'
import { myScreenService } from '@/services/myScreen.service'
import { useCan } from '@/lib/permissions'

/** Pending leave requests; shows nothing when there are none. */
export default function LeaveApprovals() {
  const allowed = useCan()('attendance.manage')
  const queryClient = useQueryClient()
  const { data } = useQuery({ queryKey: ['leave-requests'], queryFn: myScreenService.getLeaveRequests, enabled: allowed, refetchInterval: 60_000 })
  const review = useMutation({
    mutationFn: ({ id, approve }) => myScreenService.reviewLeave(id, { approve }),
    onSuccess: (res, { approve }) => {
      const skipped = res.data?.skipped || []
      toast.success(approve ? 'Leave approved' : 'Leave rejected')
      if (skipped.length) toast.warning(`Not marked as leave because they worked: ${skipped.join(', ')}`)
      queryClient.invalidateQueries()
    },
    onError: (err) => { toast.error(apiError(err, 'Could not save')); queryClient.invalidateQueries({ queryKey: ['leave-requests'] }) },
  })
  const requests = data?.data || []
  if (!allowed || !requests.length) return null

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Leave requests ({requests.length})</CardTitle></CardHeader>
      <CardContent className="divide-y">
        {requests.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{r.employee_name} · {shortDate(r.from)}{r.to !== r.from && ` – ${shortDate(r.to)}`} ({r.days} day(s), {r.type})</p>
              <p className="text-xs text-muted-foreground">{r.reason} · paid leave already taken that month: {r.balance.taken} of {r.balance.allowance}</p>
            </div>
            <Button size="sm" variant="outline" disabled={review.isPending} onClick={() => review.mutate({ id: r.id, approve: false })}>Reject</Button>
            <Button size="sm" disabled={review.isPending} onClick={() => review.mutate({ id: r.id, approve: true })}>Approve</Button>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

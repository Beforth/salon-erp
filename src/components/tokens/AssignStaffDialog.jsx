import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import TokenStaffPicker from '@/components/tokens/TokenStaffPicker'
import { tokenService } from '@/services/token.service'
import { chosenFor, needsFor } from '@/lib/tokenStaff'

/** Choose or change the staff on a service of an open token. `target`: { tokenId, assignment }. */
export default function AssignStaffDialog({ target, onClose, branchId }) {
  const queryClient = useQueryClient()
  const [picks, setPicks] = useState({})
  const assignmentId = target?.assignment.id
  useEffect(() => { setPicks({}) }, [assignmentId])

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['token-service-staff', assignmentId],
    queryFn: () => tokenService.getStaff(target.tokenId, assignmentId),
    enabled: !!target,
    refetchInterval: 15000,
    gcTime: 0,
  })
  const rows = data?.data || []
  const ids = rows.length ? chosenFor(rows[0], picks) : []

  const assign = useMutation({
    mutationFn: (body) => tokenService.setStaff(target.tokenId, assignmentId, body),
    onSuccess: () => {
      toast.success('Staff saved')
      queryClient.invalidateQueries({ queryKey: ['tokens'] })
      queryClient.invalidateQueries({ queryKey: ['rotation-queue'] })
      onClose()
    },
    onError: (err) => {
      refetch()
      toast.error(err.response?.data?.error?.message || 'Could not assign')
    },
  })

  const submit = () => {
    const overrides = []
    for (const need of needsFor(rows[0], ids, picks[0]?.removals)) {
      const reason = picks[0]?.reasons?.[need.chosen]
      if (!reason) return toast.error('Give a reason for the employee you picked')
      overrides.push({ employee_id: need.chosen, ...reason })
    }
    const removals = []
    for (const id of (rows[0].current || []).filter((x) => !ids.includes(x))) {
      const reason = picks[0]?.removals?.[id]
      if (!reason) return toast.error('Give a reason for removing the employee')
      removals.push({ employee_id: id, ...reason })
    }
    assign.mutate({ employee_ids: ids, overrides, removals })
  }

  return (
    <Dialog open={!!target} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>{target?.assignment.employee ? 'Change staff' : 'Choose staff'}</DialogTitle>
        </DialogHeader>
        {isLoading
          ? <p className="text-sm text-gray-500">Loading…</p>
          : <TokenStaffPicker branchId={branchId} rows={rows} picks={picks} onChange={setPicks} />}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={(!ids.length && !rows[0]?.current?.length) || assign.isPending} onClick={submit}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

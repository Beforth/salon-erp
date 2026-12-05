import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { breakQueueService } from '@/services/breakQueue.service'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

/**
 * Asked when someone other than the next person in the check-in queue is picked for a service.
 * The choices are managed in Settings → Breaks & Queue.
 */
export default function QueueOverrideDialog({ open, onOpenChange, suggestedName, chosenName, onConfirm }) {
  const [reasonId, setReasonId] = useState('')
  const [note, setNote] = useState('')
  const { data, isLoading } = useQuery({ queryKey: ['override-reasons'], queryFn: () => breakQueueService.getReasons(), enabled: open })
  const reasons = data?.data || []

  useEffect(() => { if (open) { setReasonId(''); setNote('') } }, [open])

  const submit = () => { if (reasonId) onConfirm({ reason_id: reasonId, note: note.trim() || null }) }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]" onKeyDown={(e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); e.stopPropagation(); submit() } }}>
        <DialogHeader>
          <DialogTitle>Why {chosenName}?</DialogTitle>
          <p className="text-sm text-gray-500">
            {suggestedName ? <><span className="font-medium text-foreground">{suggestedName}</span> is next in the queue. </> : null}
            Say why {chosenName} is taking this service instead.
          </p>
        </DialogHeader>

        <div className="space-y-3">
          {isLoading ? null : reasons.length === 0 ? (
            <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800">No reasons are set up. Ask an admin to add some in Settings → Breaks &amp; Queue.</p>
          ) : (
            <div className="space-y-1.5">
              {reasons.map((r) => (
                <label key={r.id} className={`flex cursor-pointer items-center gap-2 rounded-md border p-2.5 text-sm ${reasonId === r.id ? 'border-primary bg-primary/5' : 'hover:bg-gray-50'}`}>
                  <input type="radio" name="queue-override-reason" className="h-4 w-4" checked={reasonId === r.id} onChange={() => setReasonId(r.id)} />
                  {r.name}
                </label>
              ))}
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="override-note">Note (optional)</Label>
            <Input id="override-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="Anything worth remembering" />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={!reasonId}>Use {chosenName}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

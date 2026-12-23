import { useEffect, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { inventoryService } from '@/services/inventory.service'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const round = (n) => Math.round(n * 1000) / 1000

/**
 * Expected vs actual for one bottle in use: the system's expected amount left (full bottle less what the
 * recipes used) next to what was really measured. Saving sets the bottle's remaining amount to the actual one.
 */
export default function ContainerCheckDialog({ container, onOpenChange, onSaved }) {
  const queryClient = useQueryClient()
  const [actual, setActual] = useState('')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (container) { setActual(''); setNotes('') }
  }, [container])

  const save = useMutation({
    mutationFn: (body) => inventoryService.recordContainerCheck(container.open_container_id, body),
    onSuccess: (res) => {
      const updated = res?.data || res
      toast.success('Actual amount saved')
      queryClient.invalidateQueries({ queryKey: ['open-containers'] })
      queryClient.invalidateQueries({ queryKey: ['bottle-lifecycle-detail', container.open_container_id] })
      onSaved?.(updated)
      onOpenChange(false)
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || 'Could not save the actual amount'),
  })

  if (!container) return null
  const unit = container.volume_unit
  const expected = Number(container.remaining_volume)
  const actualNum = actual === '' ? null : Number(actual)
  const valid = actualNum != null && Number.isFinite(actualNum) && actualNum >= 0 && actualNum <= Number(container.initial_volume)
  const diff = valid ? round(expected - actualNum) : null

  const submit = (e) => {
    e.preventDefault()
    if (!valid) {
      toast.error(`Enter the amount left, from 0 to ${container.initial_volume} ${unit}`)
      return
    }
    save.mutate({ actual_volume: actualNum, notes: notes.trim() || null })
  }

  return (
    <Dialog open={!!container} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Expected vs actual · {container.product_name}</DialogTitle>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border p-3">
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">Full bottle</p>
              <p className="mt-1 font-mono text-lg font-bold">{container.initial_volume}</p>
              <p className="text-xs text-muted-foreground">{unit}</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">Used by recipes</p>
              <p className="mt-1 font-mono text-lg font-bold">{round(container.initial_volume - expected)}</p>
              <p className="text-xs text-muted-foreground">{unit}</p>
            </div>
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
              <p className="text-[11px] font-semibold uppercase text-muted-foreground">Expected left</p>
              <p className="mt-1 font-mono text-lg font-bold">{expected}</p>
              <p className="text-xs text-muted-foreground">{unit}</p>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="check-actual">Actual left when measured ({unit})</Label>
            <Input
              id="check-actual"
              type="number"
              inputMode="decimal"
              min="0"
              max={container.initial_volume}
              step="any"
              autoFocus
              value={actual}
              onChange={(e) => setActual(e.target.value)}
              placeholder={`e.g. ${Math.max(0, Math.round(expected * 0.9))}`}
            />
            {diff != null && (
              <p className={`text-sm font-medium ${diff > 0 ? 'text-rose-600' : diff < 0 ? 'text-emerald-700' : 'text-muted-foreground'}`}>
                {diff > 0
                  ? `${diff} ${unit} less than expected (used outside the recipes or lost)`
                  : diff < 0
                    ? `${Math.abs(diff)} ${unit} more than expected (recipes use more than staff really use)`
                    : 'Matches what was expected'}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="check-notes">Notes (optional)</Label>
            <Input id="check-notes" maxLength={300} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Weighed on the backbar scale" />
          </div>
          <p className="text-xs text-muted-foreground">
            Saving sets the bottle&apos;s remaining amount to the actual amount, so the next bills use from what is really in it.
            {valid && actualNum === 0 ? ' At 0 the bottle is marked empty.' : ''}
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="submit" disabled={save.isPending || !valid}>
              {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save actual
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

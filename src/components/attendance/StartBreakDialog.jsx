import { useState, useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { breakQueueService } from '@/services/breakQueue.service'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Coffee, Briefcase, Loader2 } from 'lucide-react'

/** What a break costs when it runs long, in words the cashier can read out. */
export function overrunText(type) {
  const after = type?.consequence === 'cut_pay'
    ? 'Only the pay for that time is cut; the shift is not marked incomplete for it.'
    : 'The shift is left incomplete by that time, so its completion rule applies (a penalty, hours off pay, or time to make up).'
  if (!type || type.kind !== 'internal') return `The whole break is cut from the shift. ${after}`
  const grace = type.grace_minutes ? ` (${type.grace_minutes} min grace)` : ''
  return type.overrun_mode === 'whole_break'
    ? `Inside the allowed time${grace} the break is paid. If it runs longer, the WHOLE break is cut. ${after}`
    : `Inside the allowed time${grace} the break is paid. If it runs longer, only the EXTRA minutes are cut. ${after}`
}

/**
 * Asks only which break this is:
 *   internal = allowed by the salon (lunch, tea); its minutes come filled in and can be changed for this one break
 *   external = the employee's own work; no time is asked, start and end record how long it was
 * Grace, the overrun rule and what the cut time costs come from the break type (Settings > Queue & Breaks > Break types).
 */
export default function StartBreakDialog({ open, onOpenChange, employeeName, pending, onConfirm }) {
  const [kind, setKind] = useState('internal')
  const [typeId, setTypeId] = useState('')
  const [minutes, setMinutes] = useState('')

  const { data, isLoading } = useQuery({ queryKey: ['break-types'], queryFn: () => breakQueueService.getBreakTypes(), enabled: open })
  const types = (data?.data || []).filter((t) => t.kind === kind)

  const pick = (t) => {
    setTypeId(t?.id || '')
    setMinutes(t?.default_minutes ? String(t.default_minutes) : '')
  }

  useEffect(() => { if (open) { setKind('internal'); pick(null) } }, [open])

  // Pick the first type of the kind when the kind changes or the list arrives.
  useEffect(() => {
    if (open && !types.find((t) => t.id === typeId)) pick(types[0])
  }, [open, kind, data]) // eslint-disable-line react-hooks/exhaustive-deps

  const grace = types.find((t) => t.id === typeId)?.grace_minutes || 0
  const minutesNumber = Number(minutes)
  const valid = kind === 'external' || (Number.isInteger(minutesNumber) && minutesNumber >= 1 && minutesNumber <= 480)

  const submit = () => {
    if (!valid || pending) return
    onConfirm({
      kind,
      ...(typeId ? { type_id: typeId } : {}),
      ...(kind === 'internal' ? { minutes: minutesNumber } : {}),
    })
  }

  const Choice = ({ value, icon: Icon, title, text }) => (
    <button
      type="button"
      onClick={() => { setKind(value); setTypeId('') }}
      className={`flex-1 rounded-lg border p-3 text-left transition-colors ${kind === value ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-gray-50'}`}
    >
      <Icon className="mb-1 h-5 w-5 text-primary" />
      <p className="text-sm font-medium">{title}</p>
      <p className="text-xs text-muted-foreground">{text}</p>
    </button>
  )

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-[460px] max-h-[90vh] overflow-y-auto"
        onKeyDown={(e) => { if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); submit() } }}
      >
        <DialogHeader>
          <DialogTitle>Start break{employeeName ? ` — ${employeeName}` : ''}</DialogTitle>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex gap-2">
            <Choice value="internal" icon={Coffee} title="Internal break" text="Lunch or anything the salon allows" />
            <Choice value="external" icon={Briefcase} title="External break" text="Personal work outside the salon" />
          </div>

          <div className="space-y-1.5">
            <Label>{kind === 'internal' ? 'Which break?' : 'Which reason?'}</Label>
            <div className="flex flex-wrap items-center gap-1.5">
              {types.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => pick(t)}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${t.id === typeId ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-gray-50'}`}
                >
                  {t.name}
                </button>
              ))}
            </div>
            {!isLoading && types.length === 0 && (
              <p className="text-xs text-muted-foreground">No break types yet. Add them in Settings &gt; Queue &amp; Breaks &gt; Break types.</p>
            )}
          </div>

          {kind === 'internal' && (
            <div className="space-y-1.5">
              <Label htmlFor="break-minutes">How many minutes?</Label>
              <div className="flex items-center gap-3">
                <Input id="break-minutes" type="number" min={1} max={480} className="w-32" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
                <span className="text-sm text-gray-700">Grace period: <span className="font-medium">{grace ? `${grace} min` : 'none'}</span></span>
              </div>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
          <Button onClick={submit} disabled={!valid || pending}>
            {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Coffee className="mr-2 h-4 w-4" />}
            Start break
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

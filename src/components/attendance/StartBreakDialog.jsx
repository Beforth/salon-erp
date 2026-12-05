import { useState, useEffect } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { breakQueueService } from '@/services/breakQueue.service'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Coffee, Briefcase, Loader2, Plus } from 'lucide-react'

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

/** The two things a cut break can cost. */
export const CONSEQUENCE_CHOICES = [
  ['shift_incomplete', 'Add it to shift incompletion', "The cut time leaves the shift short. The shift's completion rule decides: a penalty, hours off pay, or extra time to make up. Working extra after the shift end covers it."],
  ['cut_pay', 'Cut the money for that time', 'Only the pay for the cut duration is lost. The shift is not marked incomplete, so no further penalty applies.'],
]

/**
 * Asks what kind of break this is before it starts:
 *   internal = allowed by the salon (lunch, tea) for a set number of minutes, with grace and an overrun rule
 *   external = the employee's own work, taken off the shift hours
 * A new kind of break can be added right here.
 */
export default function StartBreakDialog({ open, onOpenChange, employeeName, pending, onConfirm }) {
  const queryClient = useQueryClient()
  const [kind, setKind] = useState('internal')
  const [typeId, setTypeId] = useState('')
  const [minutes, setMinutes] = useState('')
  const [grace, setGrace] = useState('0')
  const [mode, setMode] = useState('extra_only')
  const [consequence, setConsequence] = useState('shift_incomplete')
  const [unit, setUnit] = useState('minutes') // external break time is asked in minutes or hours
  const [newName, setNewName] = useState(null) // null = not adding; string = adding a new type

  const { data } = useQuery({ queryKey: ['break-types'], queryFn: () => breakQueueService.getBreakTypes(), enabled: open })
  const types = (data?.data || []).filter((t) => t.kind === kind)

  const useType = (t) => {
    setTypeId(t?.id || '')
    setMinutes(t?.default_minutes ? String(t.default_minutes) : '')
    setGrace(String(t?.grace_minutes ?? 0))
    setMode(t?.overrun_mode || 'extra_only')
    setConsequence(t?.consequence || 'shift_incomplete')
    setUnit('minutes')
  }

  useEffect(() => { if (open) { setKind('internal'); setNewName(null); useType(null) } }, [open]) // eslint-disable-line react-hooks/exhaustive-deps

  // Pick the first type of the kind when the kind changes or the list arrives.
  useEffect(() => {
    if (open && !types.find((t) => t.id === typeId) && newName === null) useType(types[0])
  }, [open, kind, data]) // eslint-disable-line react-hooks/exhaustive-deps

  const minutesNumber = Number(minutes)
  const graceNumber = Number(grace || 0)
  // External: the time asked for (optional), turned into minutes.
  const externalMinutes = minutes === '' ? null : Math.round(Number(minutes) * (unit === 'hours' ? 60 : 1))
  const externalOk = externalMinutes == null || (Number.isFinite(externalMinutes) && externalMinutes >= 1 && externalMinutes <= 720)
  const valid = kind === 'external'
    ? externalOk
    : (Number.isInteger(minutesNumber) && minutesNumber >= 1 && minutesNumber <= 480 && Number.isInteger(graceNumber) && graceNumber >= 0 && graceNumber <= 120)

  const addType = useMutation({
    mutationFn: () => breakQueueService.createBreakType({
      name: newName, kind, consequence,
      ...(kind === 'internal' ? { default_minutes: minutesNumber, grace_minutes: graceNumber, overrun_mode: mode } : {}),
    }),
    onSuccess: async (res) => {
      toast.success('Break type added')
      await queryClient.invalidateQueries({ queryKey: ['break-types'] })
      setTypeId(res?.data?.id || '')
      setNewName(null)
    },
    onError: (e) => toast.error(e.response?.data?.error?.message || 'Could not add the break type'),
  })

  const submit = () => {
    if (!valid || pending) return
    onConfirm({
      kind,
      ...(typeId ? { type_id: typeId } : {}),
      consequence,
      ...(kind === 'internal' ? { minutes: minutesNumber, grace_minutes: graceNumber, overrun_mode: mode } : {}),
      ...(kind === 'external' && externalMinutes ? { minutes: externalMinutes } : {}),
    })
  }

  const Choice = ({ value, icon: Icon, title, text }) => (
    <button
      type="button"
      onClick={() => { setKind(value); setNewName(null); setTypeId('') }}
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
        className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto"
        onKeyDown={(e) => { if (e.key === 'Enter' && e.target.tagName !== 'BUTTON' && newName === null) { e.preventDefault(); submit() } }}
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
                  onClick={() => { setNewName(null); useType(t) }}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${t.id === typeId && newName === null ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-gray-50'}`}
                >
                  {t.name}
                </button>
              ))}
              {newName === null && (
                <button type="button" onClick={() => { setNewName(''); setTypeId('') }} className="inline-flex items-center gap-1 rounded-full border border-dashed px-3 py-1 text-xs font-medium text-primary hover:bg-primary/5">
                  <Plus className="h-3 w-3" />New type
                </button>
              )}
            </div>
            {newName !== null && (
              <div className="flex gap-2">
                <Input autoFocus value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={100} placeholder={kind === 'internal' ? 'e.g. Prayer break' : 'e.g. Bank work'}
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (newName.trim() && valid) addType.mutate() } }} />
                <Button type="button" size="sm" onClick={() => addType.mutate()} disabled={!newName.trim() || !valid || addType.isPending}>
                  {addType.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save type'}
                </Button>
                <Button type="button" size="sm" variant="ghost" onClick={() => { setNewName(null); useType(types[0]) }}>Cancel</Button>
              </div>
            )}
            {newName !== null && kind === 'internal' && <p className="text-xs text-muted-foreground">The minutes, grace and rule below are saved with the new type.</p>}
          </div>

          {kind === 'external' && (
            <div className="space-y-1.5">
              <Label htmlFor="break-external-time">How long is the break?</Label>
              <div className="flex gap-2">
                <Input id="break-external-time" type="number" min={1} step={unit === 'hours' ? 0.25 : 1} className="w-32" value={minutes} onChange={(e) => setMinutes(e.target.value)} placeholder="e.g. 30" />
                <div className="flex overflow-hidden rounded-md border text-sm">
                  {['minutes', 'hours'].map((u) => (
                    <button key={u} type="button" onClick={() => setUnit(u)} className={`px-3 ${unit === u ? 'bg-primary text-primary-foreground' : 'hover:bg-gray-50'}`}>{u}</button>
                  ))}
                </div>
              </div>
              <p className="text-xs text-muted-foreground">The time they ask for is the limit. The start and end are recorded, and going over the limit is flagged.</p>
            </div>
          )}

          {kind === 'internal' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="break-minutes">How many minutes?</Label>
                  <Input id="break-minutes" type="number" min={1} max={480} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="break-grace">Grace minutes</Label>
                  <Input id="break-grace" type="number" min={0} max={120} value={grace} onChange={(e) => setGrace(e.target.value)} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>If the break runs longer than that</Label>
                {[
                  ['extra_only', 'Cut only the extra minutes', 'The break stays at the allowed time; the minutes above it are taken off.'],
                  ['whole_break', 'Cut the whole break', 'The full break is taken off the shift, so the shift falls short.'],
                ].map(([value, title, text]) => (
                  <label key={value} className={`flex cursor-pointer items-start gap-2 rounded-md border p-2.5 ${mode === value ? 'border-primary bg-primary/5' : 'hover:bg-gray-50'}`}>
                    <input type="radio" name="break-overrun" className="mt-0.5 h-4 w-4" checked={mode === value} onChange={() => setMode(value)} />
                    <span><span className="block text-sm font-medium">{title}</span><span className="block text-xs text-muted-foreground">{text}</span></span>
                  </label>
                ))}
              </div>
            </>
          )}

          <div className="space-y-1.5">
            <Label>{kind === 'external' ? 'The break is cut from the shift. Then:' : 'When time is cut, what does it cost?'}</Label>
            {CONSEQUENCE_CHOICES.map(([value, title, text]) => (
              <label key={value} className={`flex cursor-pointer items-start gap-2 rounded-md border p-2.5 ${consequence === value ? 'border-primary bg-primary/5' : 'hover:bg-gray-50'}`}>
                <input type="radio" name="break-consequence" className="mt-0.5 h-4 w-4" checked={consequence === value} onChange={() => setConsequence(value)} />
                <span><span className="block text-sm font-medium">{title}</span><span className="block text-xs text-muted-foreground">{text}</span></span>
              </label>
            ))}
          </div>

          <p className="rounded-md bg-gray-50 p-2.5 text-xs text-muted-foreground">
            {overrunText({ kind, grace_minutes: graceNumber, overrun_mode: mode, consequence })}
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={pending}>Cancel</Button>
          <Button onClick={submit} disabled={!valid || pending || newName !== null}>
            {pending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Coffee className="mr-2 h-4 w-4" />}
            Start break
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

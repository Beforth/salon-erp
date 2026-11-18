import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { shiftService } from '@/services/shift.service'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const HHMM_RE = /^([01]\d|2[0-3]):[0-5]\d$/
const EMPTY = { name: '', start_time: '', end_time: '', color_code: '#6366f1', grace_period: '5', overtime_allowed: true, overtime_extra_percent: '' }

/** Create or edit a shift without leaving the schedule. Late fines and punctuality rules stay on the full form. */
export default function ShiftQuickDialog({ open, onOpenChange, shiftId = null, onSaved }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const isEditing = !!shiftId

  const { data, isLoading } = useQuery({
    queryKey: ['shift', shiftId],
    queryFn: () => shiftService.getShiftById(shiftId),
    enabled: open && isEditing,
  })

  useEffect(() => {
    if (!open) return
    if (!isEditing) { setForm(EMPTY); return }
    const s = data?.data
    if (!s) return
    setForm({
      name: s.name || '',
      start_time: s.start_time || '',
      end_time: s.end_time || '',
      color_code: s.color_code || '#6366f1',
      grace_period: String(s.grace_period ?? 5),
      overtime_allowed: s.overtime_allowed !== false,
      overtime_extra_percent: s.overtime_extra_percent == null ? '' : String(s.overtime_extra_percent),
    })
  }, [open, isEditing, data])

  const set = (patch) => setForm((f) => ({ ...f, ...patch }))

  const submit = async (e) => {
    e.preventDefault()
    const grace = Number(form.grace_period)
    const pct = String(form.overtime_extra_percent).trim() === '' ? null : Number(form.overtime_extra_percent)
    if (!form.name.trim()) return toast.error('Shift name is required')
    if (!HHMM_RE.test(form.start_time) || !HHMM_RE.test(form.end_time)) return toast.error('Start and end time are required')
    if (!Number.isInteger(grace) || grace < 0 || grace > 120) return toast.error('Grace period must be 0–120 minutes')
    if (pct !== null && (!Number.isFinite(pct) || pct < 0 || pct > 500)) return toast.error('Overtime extra pay must be between 0 and 500 percent')
    const payload = {
      name: form.name.trim(), start_time: form.start_time, end_time: form.end_time, color_code: form.color_code,
      grace_period: grace, overtime_allowed: form.overtime_allowed, overtime_extra_percent: pct,
    }
    setSaving(true)
    try {
      const res = isEditing ? await shiftService.updateShift(shiftId, payload) : await shiftService.createShift(payload)
      toast.success(isEditing ? 'Shift updated' : 'Shift created')
      queryClient.invalidateQueries({ queryKey: ['shifts'] })
      queryClient.invalidateQueries({ queryKey: ['shift', shiftId] })
      onSaved?.(res?.data)
      onOpenChange(false)
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to save shift')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader><DialogTitle>{isEditing ? 'Edit shift' : 'New shift'}</DialogTitle></DialogHeader>
        {isEditing && isLoading ? (
          <div className="grid place-items-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label htmlFor="qs-name">Name</Label>
              <Input id="qs-name" value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="Morning" autoFocus />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="qs-start">Start</Label>
                <Input id="qs-start" type="time" value={form.start_time} onChange={(e) => set({ start_time: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="qs-end">End</Label>
                <Input id="qs-end" type="time" value={form.end_time} onChange={(e) => set({ end_time: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="qs-grace">Grace (minutes)</Label>
                <Input id="qs-grace" type="number" min="0" max="120" value={form.grace_period} onChange={(e) => set({ grace_period: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="qs-color">Colour</Label>
                <Input id="qs-color" type="color" value={form.color_code} onChange={(e) => set({ color_code: e.target.value })} className="h-9 p-1" />
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.overtime_allowed} onChange={(e) => set({ overtime_allowed: e.target.checked })} />
              Overtime allowed
            </label>
            {form.overtime_allowed && (
              <div>
                <Label htmlFor="qs-ot">Overtime extra pay % (empty = payroll default)</Label>
                <Input id="qs-ot" type="number" min="0" max="500" value={form.overtime_extra_percent} onChange={(e) => set({ overtime_extra_percent: e.target.value })} />
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              Late fines, half-day rules and punctuality rewards are on the{' '}
              <button type="button" className="text-primary underline" onClick={() => navigate(isEditing ? `/shifts/${shiftId}/edit` : '/shifts/new')}>full shift form</button>.
            </p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>{saving ? 'Saving…' : isEditing ? 'Save' : 'Create shift'}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}

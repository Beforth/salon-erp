import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { breakQueueService } from '@/services/breakQueue.service'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { SelectField } from '@/components/ui/select-field'
import { Coffee, Plus, Pencil, Trash2, Loader2 } from 'lucide-react'
import { confirmAction } from '@/lib/dialogs'
import { overrunText } from '@/components/attendance/StartBreakDialog'

const EMPTY_TYPE = { name: '', kind: 'internal', default_minutes: '30', grace_minutes: '5', overrun_mode: 'extra_only', consequence: 'shift_incomplete', is_active: true }
const apiError = (fallback) => (err) => toast.error(err.response?.data?.error?.message || fallback)

function BreakTypes() {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(null) // null | 'new' | a break type
  const [form, setForm] = useState(EMPTY_TYPE)
  const { data, isLoading } = useQuery({ queryKey: ['break-types', 'all'], queryFn: () => breakQueueService.getBreakTypes({ all: true }) })
  const types = data?.data || []
  const refresh = () => { queryClient.invalidateQueries({ queryKey: ['break-types'] }) }

  const save = useMutation({
    mutationFn: () => {
      const internal = form.kind === 'internal'
      const body = {
        name: form.name, kind: form.kind, is_active: form.is_active, consequence: form.consequence,
        ...(internal ? { default_minutes: Number(form.default_minutes), grace_minutes: Number(form.grace_minutes || 0), overrun_mode: form.overrun_mode } : {}),
      }
      return editing === 'new' ? breakQueueService.createBreakType(body) : breakQueueService.updateBreakType(editing.id, body)
    },
    onSuccess: () => { toast.success('Break type saved'); refresh(); setEditing(null) },
    onError: apiError('Could not save'),
  })
  const remove = useMutation({
    mutationFn: (id) => breakQueueService.deleteBreakType(id),
    onSuccess: () => { toast.success('Deleted'); refresh() },
    onError: apiError('Could not delete'),
  })

  const open = (t) => {
    setEditing(t || 'new')
    setForm(t ? { name: t.name, kind: t.kind, default_minutes: String(t.default_minutes ?? ''), grace_minutes: String(t.grace_minutes ?? 0), overrun_mode: t.overrun_mode, consequence: t.consequence || 'shift_incomplete', is_active: t.is_active } : EMPTY_TYPE)
  }
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2"><Coffee className="h-5 w-5" />Break types</CardTitle>
            <CardDescription>
              Shown when a break is started. An internal break is paid up to its allowed minutes; what happens when it runs longer is set per type.
              An external break (personal work) is taken off the shift hours, and the shift completion rule then decides the penalty or the time to make up.
            </CardDescription>
          </div>
          <Button size="sm" onClick={() => open(null)}><Plus className="mr-1 h-4 w-4" />Add</Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div> : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead><TableHead>Kind</TableHead><TableHead>Allowed</TableHead><TableHead>Grace</TableHead>
                <TableHead>If it runs longer</TableHead><TableHead>Status</TableHead><TableHead className="w-[90px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {types.length === 0 && <TableRow><TableCell colSpan={7} className="py-6 text-center text-gray-500">No break types yet</TableCell></TableRow>}
              {types.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-medium">{t.name}</TableCell>
                  <TableCell><Badge variant={t.kind === 'internal' ? 'default' : 'outline'}>{t.kind === 'internal' ? 'Internal' : 'External'}</Badge></TableCell>
                  <TableCell>{t.kind === 'internal' ? `${t.default_minutes} min` : '—'}</TableCell>
                  <TableCell>{t.kind === 'internal' ? `${t.grace_minutes} min` : '—'}</TableCell>
                  <TableCell className="text-sm">{t.kind === 'internal' ? (t.overrun_mode === 'whole_break' ? 'Whole break taken off' : 'Only the extra minutes') : 'Whole break taken off'}</TableCell>
                  <TableCell><Badge variant={t.is_active ? 'default' : 'secondary'}>{t.is_active ? 'Active' : 'Hidden'}</Badge></TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => open(t)}><Pencil className="h-3 w-3" /></Button>
                      <Button size="sm" variant="ghost" className="text-red-600" onClick={async () => { if (await confirmAction(`Delete "${t.name}"? Days already worked out keep their figures.`)) remove.mutate(t.id) }}><Trash2 className="h-3 w-3" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader><DialogTitle>{editing === 'new' ? 'Add break type' : 'Edit break type'}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label>Name</Label><Input value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="Lunch" /></div>
            <div className="space-y-1.5">
              <Label>Kind</Label>
              <SelectField className="h-10 w-full rounded-md border px-3" value={form.kind} onChange={(e) => set('kind', e.target.value)}>
                <option value="internal">Internal (allowed by the salon: lunch, tea)</option>
                <option value="external">External (personal work)</option>
              </SelectField>
            </div>
            {form.kind === 'internal' && (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Allowed minutes</Label><Input type="number" min={1} value={form.default_minutes} onChange={(e) => set('default_minutes', e.target.value)} /></div>
                  <div className="space-y-1.5"><Label>Grace minutes</Label><Input type="number" min={0} value={form.grace_minutes} onChange={(e) => set('grace_minutes', e.target.value)} /></div>
                </div>
                <div className="space-y-1.5">
                  <Label>If the break runs longer</Label>
                  <SelectField className="h-10 w-full rounded-md border px-3" value={form.overrun_mode} onChange={(e) => set('overrun_mode', e.target.value)}>
                    <option value="extra_only">Take off only the extra minutes</option>
                    <option value="whole_break">Take off the whole break</option>
                  </SelectField>
                </div>
              </>
            )}
            <div className="space-y-1.5">
              <Label>What does the cut time cost?</Label>
              <SelectField className="h-10 w-full rounded-md border px-3" value={form.consequence} onChange={(e) => set('consequence', e.target.value)}>
                <option value="shift_incomplete">Add it to shift incompletion (completion rule applies)</option>
                <option value="cut_pay">Cut the money for that time only</option>
              </SelectField>
            </div>
            <p className="rounded-md bg-gray-50 p-2.5 text-xs text-muted-foreground">{overrunText({ kind: form.kind, grace_minutes: Number(form.grace_minutes || 0), overrun_mode: form.overrun_mode, consequence: form.consequence })}</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 rounded" checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} />Show this in the break pop-up</label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending || !form.name.trim()}>{save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

export default function BreakQueuePanel() {
  return <BreakTypes />
}

import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { employeeTypeService } from '@/services/employeeType.service'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Briefcase, Plus, Pencil, Trash2, Loader2 } from 'lucide-react'
import { confirmAction } from '@/lib/dialogs'

const EMPTY = { name: '', in_queue: 'yes', uses_last_bill: 'yes', is_active: true }
const apiError = (fallback) => (err) => toast.error(err.response?.data?.error?.message || fallback)

export default function EmployeeTypesPanel() {
  const queryClient = useQueryClient()
  const [editing, setEditing] = useState(null) // null | 'new' | a type
  const [form, setForm] = useState(EMPTY)
  const { data, isLoading } = useQuery({ queryKey: ['employee-types', 'all'], queryFn: () => employeeTypeService.getTypes({ all: true }) })
  const types = data?.data || []
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['employee-types'] })
    queryClient.invalidateQueries({ queryKey: ['users'] })
    queryClient.invalidateQueries({ queryKey: ['rotation-queue'] })
  }

  const save = useMutation({
    mutationFn: () => {
      const body = { name: form.name, in_queue: form.in_queue === 'yes', uses_last_bill: form.uses_last_bill === 'yes', is_active: form.is_active }
      return editing === 'new' ? employeeTypeService.createType(body) : employeeTypeService.updateType(editing.id, body)
    },
    onSuccess: () => { toast.success('Employee type saved'); refresh(); setEditing(null) },
    onError: apiError('Could not save'),
  })
  const remove = useMutation({
    mutationFn: (id) => employeeTypeService.deleteType(id),
    onSuccess: () => { toast.success('Deleted'); refresh() },
    onError: apiError('Could not delete'),
  })

  const open = (t) => {
    setEditing(t || 'new')
    setForm(t ? { name: t.name, in_queue: t.in_queue ? 'yes' : 'no', uses_last_bill: t.uses_last_bill === false ? 'no' : 'yes', is_active: t.is_active } : EMPTY)
  }
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2"><Briefcase className="h-5 w-5" />Employee types</CardTitle>
            <CardDescription>
              Kinds of staff, such as Hair Dresser or House Keeping. Each type decides whether its people appear in the check-in queue at billing, and whether payroll rounds their hours to the last bill.
              Assign a type on the staff form (Employment tab). Staff with no type stay in the queue.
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
                <TableHead>Name</TableHead><TableHead>In the queue</TableHead><TableHead>Pay to last bill</TableHead><TableHead>Staff</TableHead><TableHead>Status</TableHead><TableHead className="w-[90px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {types.length === 0 && <TableRow><TableCell colSpan={6} className="py-6 text-center text-gray-500">No employee types yet</TableCell></TableRow>}
              {types.map((t) => (
                <TableRow key={t.id}>
                  <TableCell className="font-medium">{t.name}</TableCell>
                  <TableCell><Badge variant={t.in_queue ? 'default' : 'outline'}>{t.in_queue ? 'Yes' : 'No'}</Badge></TableCell>
                  <TableCell><Badge variant={t.uses_last_bill === false ? 'outline' : 'default'}>{t.uses_last_bill === false ? 'No' : 'Yes'}</Badge></TableCell>
                  <TableCell>{t.employee_count ?? 0}</TableCell>
                  <TableCell><Badge variant={t.is_active ? 'default' : 'secondary'}>{t.is_active ? 'Active' : 'Hidden'}</Badge></TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button size="sm" variant="ghost" onClick={() => open(t)}><Pencil className="h-3 w-3" /></Button>
                      <Button size="sm" variant="ghost" className="text-red-600" onClick={async () => { if (await confirmAction(`Delete "${t.name}"?`)) remove.mutate(t.id) }}><Trash2 className="h-3 w-3" /></Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-[440px]">
          <DialogHeader><DialogTitle>{editing === 'new' ? 'Add employee type' : 'Edit employee type'}</DialogTitle></DialogHeader>
          <div className="space-y-5 py-1">
            <div className="space-y-1.5">
              <Label>Name</Label>
              <Input className="h-10" value={form.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Hair Dresser" />
            </div>

            <div className="space-y-1.5">
              <Label>Should this type be in the queue?</Label>
              <div className="grid grid-cols-2 gap-3">
                {[['yes', 'Yes', 'Joins the check-in queue'], ['no', 'No', 'Never appears in the queue']].map(([value, title, hint]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => set('in_queue', value)}
                    className={`rounded-md border p-3 text-left transition-colors ${form.in_queue === value ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-gray-50'}`}
                  >
                    <span className="block text-sm font-medium">{title}</span>
                    <span className="block text-xs text-muted-foreground">{hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Is payroll time rounded to the last bill?</Label>
              <div className="grid grid-cols-2 gap-3">
                {[['yes', 'Yes', 'Service staff: hours count to the last bill'], ['no', 'No', 'Reception, house keeping: the real check-out counts']].map(([value, title, hint]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => set('uses_last_bill', value)}
                    className={`rounded-md border p-3 text-left transition-colors ${form.uses_last_bill === value ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'hover:bg-gray-50'}`}
                  >
                    <span className="block text-sm font-medium">{title}</span>
                    <span className="block text-xs text-muted-foreground">{hint}</span>
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 rounded-md border p-3 text-sm">
              <input type="checkbox" className="h-4 w-4 rounded" checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} />
              <span>Offer this type on the staff form</span>
            </label>
          </div>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending || !form.name.trim()}>{save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

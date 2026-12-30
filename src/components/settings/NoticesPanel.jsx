import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { apiError } from '@/components/employee/format'
import { myScreenService } from '@/services/myScreen.service'
import { branchService } from '@/services/branch.service'

const EMPTY = { title: '', message: '', branch_id: '' }

export default function NoticesPanel() {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(EMPTY)
  const { data } = useQuery({ queryKey: ['notices'], queryFn: myScreenService.getNotices })
  const { data: branchData } = useQuery({ queryKey: ['branches'], queryFn: () => branchService.getBranches() })
  const branches = branchData?.data || []
  const done = (text) => () => { toast.success(text); queryClient.invalidateQueries({ queryKey: ['notices'] }) }
  const onError = (err) => toast.error(apiError(err, 'Could not save'))
  const add = useMutation({ mutationFn: myScreenService.addNotice, onSuccess: () => { setForm(EMPTY); done('Notice posted')() }, onError })
  const remove = useMutation({ mutationFn: myScreenService.removeNotice, onSuccess: done('Notice removed'), onError })
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notices</CardTitle>
        <CardDescription>Messages shown on the employee Home screen, such as holidays or meetings.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); add.mutate(form) }}>
          <Input required maxLength={120} placeholder="Title" aria-label="Title" value={form.title} onChange={set('title')} />
          <textarea required maxLength={1000} rows={3} placeholder="Message" aria-label="Message" className="w-full rounded-md border bg-background px-3 py-2 text-sm" value={form.message} onChange={set('message')} />
          <div className="flex flex-wrap gap-2">
            <select aria-label="Branch" className="h-10 rounded-md border bg-background px-3 text-sm" value={form.branch_id} onChange={set('branch_id')}>
              <option value="">All branches</option>
              {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.name || b.branch_name}</option>)}
            </select>
            <Button type="submit" loading={add.isPending}>Post notice</Button>
          </div>
        </form>
        <ul className="divide-y">
          {(data?.data || []).map((n) => (
            <li key={n.id} className="flex items-start gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{n.title}</p>
                <p className="whitespace-pre-line text-sm text-muted-foreground">{n.message}</p>
              </div>
              <Button size="sm" variant="ghost" aria-label={`Remove ${n.title}`} onClick={() => remove.mutate(n.id)}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

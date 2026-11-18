import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { tokenService } from '@/services/token.service'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#0ea5e9', '#a855f7', '#64748b']
const errMsg = (e) => e?.response?.data?.error?.message || 'Something went wrong'

/** Create and tidy up the token categories. Each category counts its tokens on its own (prefix + 001, 002 ...). */
export default function TokenCategoriesDialog({ open, onOpenChange }) {
  const queryClient = useQueryClient()
  const [form, setForm] = useState({ name: '', prefix: '', color_code: COLORS[0] })
  const [editing, setEditing] = useState(null) // { id, name, prefix }

  const { data, isLoading } = useQuery({
    queryKey: ['token-categories', 'all'],
    queryFn: () => tokenService.getCategories({ include_inactive: true }),
    enabled: open,
  })
  const rows = data?.data || []
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['token-categories'] })
    queryClient.invalidateQueries({ queryKey: ['tokens'] })
  }

  const create = useMutation({
    mutationFn: () => tokenService.createCategory(form),
    onSuccess: () => { toast.success('Category added'); setForm((f) => ({ ...f, name: '', prefix: '' })); refresh() },
    onError: (e) => toast.error(errMsg(e)),
  })
  const update = useMutation({
    mutationFn: ({ id, ...patch }) => tokenService.updateCategory(id, patch),
    onSuccess: () => { setEditing(null); refresh() },
    onError: (e) => toast.error(errMsg(e)),
  })

  const canAdd = form.name.trim() && /^[A-Za-z0-9]{1,6}$/.test(form.prefix.trim())

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Token categories</DialogTitle></DialogHeader>
        <p className="text-sm text-muted-foreground">
          A token picks one category when it is issued. Every category counts on its own: a category with prefix <b>V</b> gives V001, V002 …, while tokens without a category keep the plain count.
        </p>

        <form
          onSubmit={(e) => { e.preventDefault(); if (canAdd) create.mutate() }}
          className="grid grid-cols-[1fr_90px_auto] items-end gap-2"
        >
          <div>
            <Label htmlFor="tc-name">Name</Label>
            <Input id="tc-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="VIP" maxLength={60} />
          </div>
          <div>
            <Label htmlFor="tc-prefix">Prefix</Label>
            <Input id="tc-prefix" value={form.prefix} onChange={(e) => setForm({ ...form, prefix: e.target.value.toUpperCase() })} placeholder="V" maxLength={6} className="font-mono" />
          </div>
          <Button type="submit" disabled={!canAdd || create.isPending}>
            {create.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          </Button>
          <div className="col-span-3 flex items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Colour</span>
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                onClick={() => setForm({ ...form, color_code: c })}
                className={`h-5 w-5 rounded-full ${form.color_code === c ? 'ring-2 ring-offset-1 ring-primary' : ''}`}
                style={{ background: c }}
              />
            ))}
          </div>
        </form>

        <div className="rounded-lg border">
          {isLoading ? (
            <div className="grid place-items-center py-8"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          ) : rows.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">No categories yet.</p>
          ) : rows.map((c) => (
            <div key={c.id} className="flex items-center gap-2 border-b px-3 py-2 last:border-b-0">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color_code || '#94a3b8' }} />
              {editing?.id === c.id ? (
                <>
                  <Input value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="h-8" />
                  <Input value={editing.prefix} onChange={(e) => setEditing({ ...editing, prefix: e.target.value.toUpperCase() })} className="h-8 w-20 font-mono" maxLength={6} />
                  <Button size="sm" onClick={() => update.mutate({ id: c.id, name: editing.name, prefix: editing.prefix })} disabled={update.isPending}>Save</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
                </>
              ) : (
                <>
                  <div className={`min-w-0 flex-1 ${c.is_active ? '' : 'opacity-50'}`}>
                    <span className="font-medium">{c.name}</span>
                    <span className="ml-2 font-mono text-xs text-muted-foreground">{c.prefix}</span>
                    <span className="ml-2 text-xs text-muted-foreground">{c.token_count} token{c.token_count === 1 ? '' : 's'}</span>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => setEditing({ id: c.id, name: c.name, prefix: c.prefix })}>Edit</Button>
                  <Button size="sm" variant="ghost" onClick={() => update.mutate({ id: c.id, is_active: !c.is_active })}>{c.is_active ? 'Hide' : 'Show'}</Button>
                </>
              )}
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Changing a prefix only affects tokens issued after the change. Hidden categories can't be picked for new tokens but stay on old ones.</p>
      </DialogContent>
    </Dialog>
  )
}

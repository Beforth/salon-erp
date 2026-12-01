import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Loader2, Lock, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { roleService } from '@/services/role.service'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'

const sameSet = (a, b) => a.length === b.length && a.every((k) => b.includes(k))

/** Full-page editor for the permissions of one role. */
export default function RoleFormPage() {
  const { role } = useParams()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [selected, setSelected] = useState([])

  const { data, isLoading, error } = useQuery({
    queryKey: ['role', role],
    queryFn: () => roleService.getRole(role),
    // A background refetch must not overwrite unsaved ticks.
    refetchOnWindowFocus: false,
  })
  const detail = data?.data

  useEffect(() => {
    if (detail) setSelected(detail.permissions)
  }, [detail])

  const goBack = () => navigate('/settings?tab=roles')

  const save = useMutation({
    mutationFn: () => roleService.updatePermissions(role, selected),
    onSuccess: (res) => {
      toast.success('Permissions updated')
      queryClient.setQueryData(['role', role], res)
      queryClient.invalidateQueries({ queryKey: ['roles'] })
      goBack()
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || 'Failed to save permissions'),
  })

  if (isLoading) {
    return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
  }
  if (error || !detail) {
    return <div className="py-10 text-center text-red-500">{error?.response?.data?.error?.message || 'Error loading role.'}</div>
  }

  const locked = detail.locked
  const total = detail.groups.reduce((n, g) => n + g.permissions.length, 0)
  const changed = !sameSet(selected, detail.permissions)

  const toggle = (keys, on) =>
    setSelected((current) => (on ? [...new Set([...current, ...keys])] : current.filter((k) => !keys.includes(k))))

  return (
    <div className="space-y-5">
      <div>
        <button type="button" onClick={goBack} className="mb-1 inline-flex items-center gap-1 text-xs text-gray-500 hover:underline">
          <ArrowLeft className="h-3 w-3" /> Roles &amp; Permissions
        </button>
        <h1 className="text-2xl font-bold text-gray-900">{locked ? 'Role' : 'Edit role'}: {detail.name}</h1>
        <p className="text-gray-500">Tick what its members may do.</p>
      </div>

      <Card>
        <CardContent className="grid gap-4 pt-6 md:grid-cols-[1fr_1fr_2fr]">
          <div className="space-y-2">
            <Label htmlFor="role_name">Role name</Label>
            <Input id="role_name" value={detail.name} readOnly disabled />
          </div>
          <div className="space-y-2">
            <Label htmlFor="role_id">Role ID</Label>
            <Input id="role_id" value={detail.role} readOnly disabled />
          </div>
          <div className="space-y-2">
            <Label htmlFor="role_description">Description</Label>
            <Input id="role_description" value={detail.description} readOnly disabled />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-gray-900">Permissions</h2>
          <Badge variant="secondary">{selected.length} of {total}</Badge>
        </div>
        {!locked && (
          <Button type="button" variant="outline" size="sm" onClick={() => setSelected(detail.default_permissions)} disabled={sameSet(selected, detail.default_permissions)}>
            <RotateCcw className="mr-2 h-4 w-4" /> Restore defaults
          </Button>
        )}
      </div>

      {locked && (
        <div className="flex items-center gap-2 rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
          <Lock className="h-4 w-4 text-primary" /> The {detail.name} always has every permission.
        </div>
      )}

      <div className="gap-5 md:columns-2 xl:columns-3">
        {detail.groups.map((group) => {
          const keys = group.permissions.map((p) => p.key)
          const count = keys.filter((k) => selected.includes(k)).length
          return (
            <Card key={group.module} className="mb-5 break-inside-avoid">
              <CardHeader className="border-b py-4">
                <label className="flex cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    className="h-4 w-4"
                    disabled={locked}
                    checked={count === keys.length}
                    ref={(el) => { if (el) el.indeterminate = count > 0 && count < keys.length }}
                    onChange={(e) => toggle(keys, e.target.checked)}
                  />
                  <CardTitle className="text-base">{group.module}</CardTitle>
                  <span className="text-xs text-muted-foreground">{count}/{keys.length}</span>
                </label>
              </CardHeader>
              <CardContent className="space-y-1 pt-3">
                {group.permissions.map((p) => (
                  <label key={p.key} className={`flex items-center gap-3 rounded-md px-1 py-1.5 text-sm ${locked ? 'text-muted-foreground' : 'cursor-pointer hover:bg-muted/50'}`}>
                    <input
                      type="checkbox"
                      className="h-4 w-4"
                      disabled={locked}
                      checked={selected.includes(p.key)}
                      onChange={(e) => toggle([p.key], e.target.checked)}
                    />
                    {p.label}
                  </label>
                ))}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {!locked && (
        <div className="sticky bottom-0 z-30 -mx-1 border-t bg-background/95 px-1 py-3 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm text-muted-foreground">{selected.length} permissions selected</span>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={goBack} disabled={save.isPending}>Cancel</Button>
              <Button type="button" onClick={() => save.mutate()} disabled={!changed || save.isPending}>
                {save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Save changes
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

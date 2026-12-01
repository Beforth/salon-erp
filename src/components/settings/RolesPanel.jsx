import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Loader2, Lock, Pencil } from 'lucide-react'
import { roleService } from '@/services/role.service'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

/** Settings tab: every role with its permission and user counts. */
export default function RolesPanel() {
  const navigate = useNavigate()
  const { data, isLoading, error } = useQuery({ queryKey: ['roles'], queryFn: roleService.getRoles })
  const roles = data?.data || []

  return (
    <Card>
      <CardHeader>
        <CardTitle>Roles &amp; Permissions</CardTitle>
        <CardDescription>Open a role to choose what its members may see and do.</CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
        ) : error ? (
          <div className="py-10 text-center text-red-500">{error.response?.data?.error?.message || 'Error loading roles.'}</div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead className="text-right">Permissions</TableHead>
                  <TableHead className="text-right">Users</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roles.map((r) => (
                  <TableRow key={r.role} className="cursor-pointer" onClick={() => navigate(`/settings/roles/${r.role}`)}>
                    <TableCell>
                      <div className="font-semibold">{r.name}</div>
                      <div className="text-xs text-muted-foreground">{r.role} · Built-in</div>
                    </TableCell>
                    <TableCell className="min-w-[220px] text-muted-foreground">{r.description}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.permission_count}</TableCell>
                    <TableCell className="text-right tabular-nums">{r.user_count}</TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-primary"
                        title={r.locked ? `View ${r.name} permissions` : `Edit ${r.name} permissions`}
                        aria-label={r.locked ? `View ${r.name} permissions` : `Edit ${r.name} permissions`}
                        onClick={(e) => { e.stopPropagation(); navigate(`/settings/roles/${r.role}`) }}
                      >
                        {r.locked ? <Lock className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

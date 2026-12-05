import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { breakQueueService } from '@/services/breakQueue.service'
import { branchService } from '@/services/branch.service'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SelectField } from '@/components/ui/select-field'
import { Loader2 } from 'lucide-react'

const EMPTY = { branch_id: '', employee_id: '', kind: '', only: '', from: '', to: '' }
const hhmm = (v) => (v ? String(v).slice(11, 16) : '')
const iso = (v) => (typeof v === 'string' ? v : new Date(v).toISOString())
const day = (v) => (v ? new Date(v).toLocaleDateString('en-IN', { timeZone: 'UTC', day: '2-digit', month: 'short' }) : '—')
const mins = (m) => (m == null ? '—' : m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`)

const OUTCOME = {
  ok: ['Within time', 'secondary'],
  within_grace: ['Within grace', 'secondary'],
  overrun: ['Overran', 'warning'],
  personal: ['Personal', 'outline'],
  over_limit: ['Over the limit', 'warning'],
  unclassified: ['Not classified', 'outline'],
  open: ['Still on break', 'outline'],
}

const FIELD = 'h-8 w-full rounded-md border bg-white px-2 text-xs'
const HEAD = 'text-xs font-semibold uppercase tracking-wide text-gray-500'

/** Every break taken: who, when, what kind, how long, the limit, and what was cut. */
export function BreakLog() {
  const [filters, setFilters] = useState(EMPTY)
  const [page, setPage] = useState(1)
  const limit = 25
  const setFilter = (k, v) => { setFilters((f) => ({ ...f, [k]: v, ...(k === 'branch_id' ? { employee_id: '' } : {}) })); setPage(1) }
  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v))

  const { data: branchesData } = useQuery({ queryKey: ['branches'], queryFn: () => branchService.getBranches() })
  const branches = branchesData?.data || []
  const { data: employeesData } = useQuery({
    queryKey: ['branch-employees', filters.branch_id],
    queryFn: () => branchService.getBranchEmployees(filters.branch_id),
    enabled: !!filters.branch_id,
  })
  const employees = employeesData?.data || []

  const { data, isLoading, isError } = useQuery({
    queryKey: ['break-records', page, params],
    queryFn: () => breakQueueService.getBreaks({ ...params, page, limit }),
    placeholderData: (prev) => prev,
  })
  const result = data?.data
  const rows = result?.rows || []
  const total = result?.total || 0
  const pages = Math.max(1, Math.ceil(total / limit))

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Break records</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="flex flex-wrap items-end gap-3 border-y bg-gray-50 px-4 py-3">
          {branches.length > 1 && (
            <div className="w-40 space-y-1">
              <Label className="text-xs text-gray-600">Branch</Label>
              <SelectField className={FIELD} value={filters.branch_id} onChange={(e) => setFilter('branch_id', e.target.value)}>
                <option value="">All branches</option>
                {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.branch_name || b.name}</option>)}
              </SelectField>
            </div>
          )}
          {filters.branch_id && (
            <div className="w-40 space-y-1">
              <Label className="text-xs text-gray-600">Employee</Label>
              <SelectField className={FIELD} value={filters.employee_id} onChange={(e) => setFilter('employee_id', e.target.value)}>
                <option value="">Everyone</option>
                {employees.map((e) => <option key={e.employee_id} value={e.employee_id}>{e.full_name}</option>)}
              </SelectField>
            </div>
          )}
          <div className="w-40 space-y-1">
            <Label className="text-xs text-gray-600">Kind</Label>
            <SelectField className={FIELD} value={filters.kind} onChange={(e) => setFilter('kind', e.target.value)}>
              <option value="">Internal and external</option>
              <option value="internal">Internal</option>
              <option value="external">External</option>
            </SelectField>
          </div>
          <div className="w-40 space-y-1">
            <Label className="text-xs text-gray-600">Show</Label>
            <SelectField className={FIELD} value={filters.only} onChange={(e) => setFilter('only', e.target.value)}>
              <option value="">All breaks</option>
              <option value="over">Went over the limit</option>
              <option value="cut">Had time cut</option>
            </SelectField>
          </div>
          <div className="w-40 space-y-1"><Label className="text-xs text-gray-600">From</Label><Input type="date" className="h-9 bg-white" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} /></div>
          <div className="w-40 space-y-1"><Label className="text-xs text-gray-600">To</Label><Input type="date" className="h-9 bg-white" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} /></div>
          {Object.keys(params).length > 0 && (
            <div><Button size="sm" variant="outline" className="h-8 bg-white text-xs" onClick={() => { setFilters(EMPTY); setPage(1) }}>Clear filters</Button></div>
          )}
        </div>

        {isLoading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
          : isError ? <p className="py-12 text-center text-red-500">Could not load the break records.</p> : (
            <Table>
              <TableHeader>
                <TableRow className="bg-white hover:bg-white">
                  <TableHead className={HEAD}>Employee</TableHead>
                  <TableHead className={HEAD}>Break</TableHead>
                  <TableHead className={HEAD}>Time</TableHead>
                  <TableHead className={HEAD}>Took / limit</TableHead>
                  <TableHead className={HEAD}>Cut</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 && <TableRow><TableCell colSpan={5} className="py-12 text-center text-gray-500">{Object.keys(params).length ? 'No breaks match these filters' : 'No breaks in this period'}</TableCell></TableRow>}
                {rows.map((r, i) => {
                  const [label, variant] = OUTCOME[r.outcome] || OUTCOME.unclassified
                  return (
                    <TableRow key={`${r.employee_id}-${r.start}-${i}`} className="align-top">
                      <TableCell>
                        <div className="font-medium text-gray-900">{r.employee || '—'}</div>
                        <div className="text-xs text-muted-foreground">{day(r.date)}{r.branch ? ` · ${r.branch}` : ''}</div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm">{r.type_name || (r.kind === 'internal' ? 'Internal' : r.kind === 'external' ? 'External' : 'Break')}</div>
                        <Badge variant={variant} className="mt-1">{label}</Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-xs text-gray-700">
                        {hhmm(iso(r.start))} <span className="text-gray-400">to</span> {r.end ? hhmm(iso(r.end)) : '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm">
                        <span className="font-medium">{mins(r.taken_minutes)}</span>
                        <span className="text-gray-400"> / {r.limit_minutes ? mins(r.limit_minutes) : 'no limit'}</span>
                        {r.exceeded_by_minutes > 0 && <div className="text-xs font-medium text-amber-700">Over by {mins(r.exceeded_by_minutes)}</div>}
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.cut_minutes > 0 ? (
                          <>
                            <span className="font-medium">{mins(r.cut_minutes)}</span>
                            <div className="text-xs text-muted-foreground">{r.consequence === 'cut_pay' ? 'Pay cut only' : 'Shift left incomplete'}</div>
                          </>
                        ) : <span className="text-gray-400">None</span>}
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          )}

        {(
          <div className="flex items-center justify-between border-t p-3 text-sm">
            <span className="text-gray-500">Page {page} of {pages} ({total} breaks)</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

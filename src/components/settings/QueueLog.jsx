import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { breakQueueService } from '@/services/breakQueue.service'
import { branchService } from '@/services/branch.service'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { SelectField } from '@/components/ui/select-field'
import { Loader2 } from 'lucide-react'

export function OverrideLog() {
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState({ branch_id: '', employee_id: '', reason_id: '', from: '', to: '' })
  const limit = 15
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
  const { data: reasonsData } = useQuery({ queryKey: ['override-reasons', 'all'], queryFn: () => breakQueueService.getReasons({ all: true }) })
  const reasons = reasonsData?.data || []

  const { data, isLoading } = useQuery({
    queryKey: ['queue-overrides', page, params],
    queryFn: () => breakQueueService.getOverrides({ ...params, page, limit }),
    placeholderData: (prev) => prev,
  })
  const rows = data?.data?.rows || []
  const total = data?.data?.total || 0
  const pages = Math.max(1, Math.ceil(total / limit))
  const when = (v) => new Date(v).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Queue records</CardTitle>
      </CardHeader>
      <CardContent className="p-0">
        <div className="flex flex-wrap items-end gap-3 border-y bg-gray-50 px-4 py-3">
          {branches.length > 1 && (
            <div className="w-40 space-y-1">
              <Label className="text-xs text-gray-600">Branch</Label>
              <SelectField className="h-8 w-full rounded-md border bg-white px-2 text-xs" value={filters.branch_id} onChange={(e) => setFilter('branch_id', e.target.value)}>
                <option value="">All branches</option>
                {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.branch_name || b.name}</option>)}
              </SelectField>
            </div>
          )}
          {filters.branch_id && (
            <div className="w-40 space-y-1">
              <Label className="text-xs text-gray-600">Employee</Label>
              <SelectField className="h-8 w-full rounded-md border bg-white px-2 text-xs" value={filters.employee_id} onChange={(e) => setFilter('employee_id', e.target.value)}>
                <option value="">Everyone</option>
                {employees.map((e) => <option key={e.employee_id} value={e.employee_id}>{e.full_name}</option>)}
              </SelectField>
            </div>
          )}
          <div className="w-40 space-y-1">
            <Label className="text-xs text-gray-600">Reason</Label>
            <SelectField className="h-8 w-full rounded-md border bg-white px-2 text-xs" value={filters.reason_id} onChange={(e) => setFilter('reason_id', e.target.value)}>
              <option value="">Any reason</option>
              {reasons.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </SelectField>
          </div>
          <div className="w-40 space-y-1"><Label className="text-xs text-gray-600">From</Label><Input type="date" className="h-9 bg-white" value={filters.from} onChange={(e) => setFilter('from', e.target.value)} /></div>
          <div className="w-40 space-y-1"><Label className="text-xs text-gray-600">To</Label><Input type="date" className="h-9 bg-white" value={filters.to} onChange={(e) => setFilter('to', e.target.value)} /></div>
          {Object.keys(params).length > 0 && (
            <div><Button size="sm" variant="outline" className="h-8 bg-white text-xs" onClick={() => { setFilters({ branch_id: '', employee_id: '', reason_id: '', from: '', to: '' }); setPage(1) }}>Clear filters</Button></div>
          )}
        </div>
        {isLoading ? <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div> : (
          <Table>
            <TableHeader>
              <TableRow className="bg-white hover:bg-white">
                {['When', 'Service', 'Next in queue / removed', 'Picked instead', 'Reason', 'Recorded by'].map((h) => <TableHead key={h} className="text-xs font-semibold uppercase tracking-wide text-gray-500">{h}</TableHead>)}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={6} className="py-12 text-center text-gray-500">{Object.keys(params).length ? 'Nothing matches these filters' : 'Nothing recorded yet'}</TableCell></TableRow>}
              {rows.map((r) => (
                <TableRow key={r.id} className="align-top">
                  <TableCell className="whitespace-nowrap text-xs">{when(r.at)}</TableCell>
                  <TableCell className="text-sm">{r.service_name || '—'}{(r.bill_number || r.token_number) && <div className="text-xs text-muted-foreground">{r.bill_number || `Token ${r.token_number}`}</div>}</TableCell>
                  <TableCell>{r.suggested_employee || '—'}</TableCell>
                  <TableCell className="font-medium">{r.chosen_employee || 'Removed'}</TableCell>
                  <TableCell className="text-sm">{r.reason}{r.note && <div className="text-xs text-muted-foreground">{r.note}</div>}</TableCell>
                  <TableCell className="text-xs">{r.recorded_by || '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {(
          <div className="flex items-center justify-between border-t p-3 text-sm">
            <span className="text-gray-500">Page {page} of {pages} ({total} records)</span>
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

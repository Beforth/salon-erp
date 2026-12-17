import { Fragment, useState } from 'react'
import { useQuery, keepPreviousData } from '@tanstack/react-query'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Pager } from '@/components/ui/pager'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { attendanceApiKeyService } from '@/services/attendanceApiKey.service'

const PAGE = 10
const OUTCOMES = [['', 'All'], ['recorded', 'Recorded'], ['orphan', 'Employee not found'], ['rejected', 'Rejected'], ['error', 'Error']]
const TONE = { recorded: 'bg-emerald-100 text-emerald-700', orphan: 'bg-amber-100 text-amber-700', rejected: 'bg-red-100 text-red-700', error: 'bg-red-100 text-red-700' }
const WHY = { unknown_employee: 'Employee not found', no_branch: 'Employee has no branch' }
const whyOf = (r) => (r.outcome === 'orphan' ? WHY[r.response?.data?.orphanReason] || r.response?.data?.orphanReason || 'Not matched' : r.outcome)
const when = (v) => new Date(v).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })

/** Every punch that came in from the device or webhook: what was sent, what we answered, and why it was refused. */
export default function WebhookLogPanel() {
  const [page, setPage] = useState(1)
  const [outcome, setOutcome] = useState('')
  const [code, setCode] = useState('')
  const [open, setOpen] = useState(null)
  const { data, isLoading, isError } = useQuery({
    queryKey: ['attendance-webhook-logs', page, outcome, code],
    queryFn: () => attendanceApiKeyService.listLogs({ page, page_size: PAGE, outcome: outcome || undefined, employee_code: code.trim() || undefined }),
    placeholderData: keepPreviousData,
    refetchInterval: 30000,
  })
  const rows = Array.isArray(data?.data) ? data.data : []
  const total = data?.meta?.total || 0
  const pick = (fn) => (v) => { fn(v); setPage(1); setOpen(null) }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Punch log</CardTitle>
        <CardDescription>Every punch sent from the device or webhook, with what was sent and what we answered. Kept for 90 days.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-md border bg-muted/50 p-0.5" role="radiogroup" aria-label="Result">
            {OUTCOMES.map(([k, label]) => (
              <button key={k} type="button" role="radio" aria-checked={outcome === k} onClick={() => pick(setOutcome)(k)}
                className={`rounded px-2.5 py-1 text-xs font-medium ${outcome === k ? 'bg-background shadow-sm' : 'text-muted-foreground'}`}>{label}</button>
            ))}
          </div>
          <Input className="h-8 w-48" placeholder="Employee code…" value={code} onChange={(e) => pick(setCode)(e.target.value)} />
        </div>
        {isLoading ? <p className="py-6 text-center text-sm text-muted-foreground">Loading…</p>
          : isError ? <p role="alert" className="py-6 text-center text-sm text-destructive">Could not load the log.</p>
          : rows.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No punches logged yet.</p> : (
          <Table>
            <TableHeader>
              <TableRow><TableHead>Time (IST)</TableHead><TableHead>Employee code</TableHead><TableHead>Result</TableHead><TableHead>Status</TableHead><TableHead>Key</TableHead><TableHead>From</TableHead><TableHead className="text-right">Ms</TableHead></TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <Fragment key={r.id}>
                  <TableRow className="cursor-pointer" onClick={() => setOpen(open === r.id ? null : r.id)}>
                    <TableCell className="whitespace-nowrap text-sm">{when(r.receivedAt)}</TableCell>
                    <TableCell className="text-sm">{r.employeeCode || '-'}</TableCell>
                    <TableCell><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONE[r.outcome] || ''}`}>{whyOf(r)}</span>{r.error && <span className="ml-2 text-xs text-red-600">{r.error}</span>}
                      {!r.error && Array.isArray(r.steps) && r.steps.find((s) => !s.ok) && r.outcome !== 'recorded' && <span className="ml-2 text-xs text-red-600">stopped at: {r.steps.filter((s) => !s.ok).slice(-1)[0].step}</span>}</TableCell>
                    <TableCell className="text-sm tabular-nums">{r.statusCode}</TableCell>
                    <TableCell className="text-sm">{r.apiKeyName || '-'}</TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.ip || '-'}</TableCell>
                    <TableCell className="text-right text-xs tabular-nums text-muted-foreground">{r.durationMs}</TableCell>
                  </TableRow>
                  {open === r.id && (
                    <TableRow>
                      <TableCell colSpan={7} className="bg-muted/30">
                        {Array.isArray(r.steps) && r.steps.length > 0 && (
                          <ol className="mb-3 space-y-0.5 text-xs">
                            {r.steps.map((s, i) => (
                              <li key={i} className={s.ok ? 'text-emerald-700' : 'font-medium text-red-600'}>
                                <span className="mr-1">{s.ok ? '✓' : '✗'}</span><b>{s.step}</b>{s.detail ? <span className="font-normal text-foreground/80"> — {s.detail}</span> : null}
                              </li>
                            ))}
                          </ol>
                        )}
                        <div className="grid gap-3 text-xs md:grid-cols-2">
                          <div><p className="mb-1 font-semibold">Sent</p><pre className="overflow-auto whitespace-pre-wrap rounded border bg-background p-2">{JSON.stringify(r.request, null, 2)}</pre></div>
                          <div><p className="mb-1 font-semibold">Answered ({r.endpoint})</p><pre className="overflow-auto whitespace-pre-wrap rounded border bg-background p-2">{JSON.stringify(r.response, null, 2)}</pre>{r.userAgent && <p className="mt-1 text-muted-foreground">{r.userAgent}</p>}</div>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </Fragment>
              ))}
            </TableBody>
          </Table>
        )}
        <Pager page={page} totalPages={Math.max(1, Math.ceil(total / PAGE))} total={total} start={(page - 1) * PAGE} pageSize={PAGE} setPage={(p) => { setPage(p); setOpen(null) }} />
      </CardContent>
    </Card>
  )
}

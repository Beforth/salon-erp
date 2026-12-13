import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { RefreshCw, Clock, CheckCircle2, XCircle, SkipForward } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { useFitRows } from '@/hooks/useFitRows'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { formatDateTime } from '@/lib/utils'
import { jobRunService } from '@/services/jobRun.service'

const STATUS_BADGE = {
  running: 'default',
  succeeded: 'success',
  failed: 'destructive',
  skipped: 'secondary',
}

const STATUS_ICON = {
  running: Clock,
  succeeded: CheckCircle2,
  failed: XCircle,
  skipped: SkipForward,
}

function formatDuration(ms) {
  if (ms == null) return '—'
  if (ms < 1000) return `${ms}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`
}

function summaryPreview(summary) {
  if (!summary || typeof summary !== 'object') return '—'
  const entries = Object.entries(summary)
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .slice(0, 3)
    .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`)
  return entries.length ? entries.join(' · ') : '—'
}

export default function JobsPage() {
  const [statusTab, setStatusTab] = useState('all')
  const [jobName, setJobName] = useState('all')
  const [page, setPage] = useState(1)
  const [detailId, setDetailId] = useState(null)
  const fit = useFitRows()
  const { pageSize } = fit
  useEffect(() => { setPage(1) }, [pageSize])

  const queryParams = {
    page,
    page_size: pageSize,
    ...(statusTab !== 'all' ? { status: statusTab } : {}),
    ...(jobName !== 'all' ? { job_name: jobName } : {}),
  }

  const { data: runsData, isLoading, refetch, isFetching, error } = useQuery({
    queryKey: ['jobRuns', queryParams],
    queryFn: () => jobRunService.list(queryParams),
    refetchInterval: 30_000,
    enabled: pageSize != null,
    placeholderData: (prev) => prev,
  })

  const { data: namesData } = useQuery({
    queryKey: ['jobNames'],
    queryFn: () => jobRunService.listNames(),
  })

  const { data: scheduledData } = useQuery({
    queryKey: ['scheduledJobs'],
    queryFn: () => jobRunService.listScheduled(),
    refetchInterval: 60_000,
  })

  const { data: detailData } = useQuery({
    queryKey: ['jobRun', detailId],
    queryFn: () => jobRunService.getById(detailId),
    enabled: !!detailId,
  })

  const runs = runsData?.data || []
  const pagination = runsData?.pagination
  const names = namesData?.data?.names || []
  const scheduled = scheduledData?.data?.scheduled || []
  const detail = detailData?.data

  const refresh = () => { if (!isFetching) refetch() }

  return (
    <DataList
      fit={fit}
      title="Jobs"
      subtitle="Scheduler execution history. Records kept for 30 days."
      headerActions={(
        <Button variant="outline" size="sm" onClick={refresh} disabled={isFetching}>
          <RefreshCw className={`mr-1.5 h-4 w-4 ${isFetching ? 'animate-spin' : ''}`} />
          Refresh<Kbd className="ml-2">r</Kbd>
        </Button>
      )}
      tabs={(
        <Tabs value={statusTab} onValueChange={(v) => { setStatusTab(v); setPage(1) }}>
          <TabsList className="h-auto flex-wrap justify-start">
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="succeeded">Succeeded</TabsTrigger>
            <TabsTrigger value="failed">Failed</TabsTrigger>
            <TabsTrigger value="running">Running</TabsTrigger>
            <TabsTrigger value="skipped">Skipped</TabsTrigger>
          </TabsList>
        </Tabs>
      )}
      summary={(
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-700">Scheduled</span>
          {scheduled.length === 0 ? (
            <span className="text-sm text-gray-500">No jobs scheduled.</span>
          ) : scheduled.map((s) => (
            <Badge key={s.branchId} variant="secondary" className="font-mono text-xs">
              branch {s.branchId.slice(0, 8)} · close {s.closeTime} · cron "{s.cronExpr}"
            </Badge>
          ))}
        </div>
      )}
      filters={(
        <div className="flex min-w-[240px] items-center gap-2">
          <Label className="text-xs font-medium text-gray-700">Job</Label>
          <SearchableSelect
            options={[{ value: 'all', label: 'All jobs' }, ...names.map(n => ({ value: n, label: n }))]}
            value={jobName}
            onChange={(v) => { setJobName(v); setPage(1) }}
            placeholder="All jobs"
          />
        </div>
      )}
      columns={[
        { header: 'Started', className: 'whitespace-nowrap font-mono text-xs', cell: (r) => formatDateTime(r.startedAt) },
        {
          header: 'Job',
          cell: (r) => (<><span className="font-medium">{r.jobName}</span>{r.jobKey && <span className="ml-2 font-mono text-xs text-muted-foreground">{r.jobKey}</span>}</>),
        },
        { header: 'Trigger', wrap: true, cell: (r) => <Badge variant="outline" className="capitalize">{r.triggeredBy}</Badge> },
        {
          header: 'Status', wrap: true,
          cell: (r) => {
            const Icon = STATUS_ICON[r.status] || Clock
            return (
              <Badge variant={STATUS_BADGE[r.status] || 'default'} className="capitalize">
                <Icon className="mr-1 inline h-3 w-3" />{r.status}
              </Badge>
            )
          },
        },
        { header: 'Duration', className: 'whitespace-nowrap', cell: (r) => formatDuration(r.durationMs) },
        {
          header: 'Summary', className: 'max-w-md text-xs text-muted-foreground',
          cell: (r) => (r.status === 'failed' ? <span className="text-destructive">{r.errorMessage || 'failed'}</span> : summaryPreview(r.summary)),
        },
      ]}
      rows={runs}
      rowKey={(r) => r.id}
      isLoading={isLoading}
      isFetching={isFetching}
      error={error}
      errorText="Could not load job runs. Try again."
      emptyTitle="No job runs yet."
      filtered={statusTab !== 'all' || jobName !== 'all'}
      onClearFilters={() => { setStatusTab('all'); setJobName('all'); setPage(1) }}
      paging={{ page, totalPages: pagination?.total_pages || 1, total: pagination?.total, setPage }}
      onOpen={(r) => setDetailId(r.id)}
      global={{ r: { run: refresh, label: 'refresh' } }}
      noun="runs"
    >
      {/* Detail dialog */}
      <Dialog open={!!detailId} onOpenChange={(open) => !open && setDetailId(null)}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detail?.jobName || 'Job run'}</DialogTitle>
            <DialogDescription>
              {detail?.jobKey && <span className="font-mono text-xs">{detail.jobKey}</span>}
            </DialogDescription>
          </DialogHeader>
          {detail && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-muted-foreground">Status</div>
                  <Badge variant={STATUS_BADGE[detail.status] || 'default'} className="capitalize mt-1">
                    {detail.status}
                  </Badge>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Trigger</div>
                  <Badge variant="outline" className="capitalize mt-1">{detail.triggeredBy}</Badge>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Started</div>
                  <div className="font-mono text-xs">{formatDateTime(detail.startedAt)}</div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Finished</div>
                  <div className="font-mono text-xs">
                    {detail.finishedAt ? formatDateTime(detail.finishedAt) : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-muted-foreground">Duration</div>
                  <div>{formatDuration(detail.durationMs)}</div>
                </div>
              </div>

              {detail.summary && Object.keys(detail.summary).length > 0 && (
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Summary</div>
                  <pre className="bg-muted rounded-md p-3 text-xs overflow-x-auto">
                    {JSON.stringify(detail.summary, null, 2)}
                  </pre>
                </div>
              )}

              {detail.errorMessage && (
                <div>
                  <div className="text-xs text-muted-foreground mb-1">Error</div>
                  <pre className="bg-destructive/10 text-destructive rounded-md p-3 text-xs overflow-x-auto whitespace-pre-wrap">
                    {detail.errorMessage}
                    {detail.errorStack && `\n\n${detail.errorStack}`}
                  </pre>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </DataList>
  )
}

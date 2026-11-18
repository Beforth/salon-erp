import { useQuery } from '@tanstack/react-query'
import { reportsService } from '@/services/reports.service'
import { DataTable, Empty, Kpi, Panel, ReportError, ReportLoading } from './ReportKit'

export default function TokensReport({ from, to, branchId }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['hub-tokens', from, to, branchId],
    queryFn: () => reportsService.hubTokens({ start_date: from, end_date: to, branch_id: branchId || undefined }).then((r) => r.data),
  })
  if (isLoading) return <ReportLoading />
  if (error) return <ReportError error={error} retry={refetch} />

  const t = data.totals
  const max = Math.max(1, ...data.by_category.map((c) => c.issued))

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi label="Tokens issued" value={t.issued} />
        <Kpi label="Billed" value={t.consumed} />
        <Kpi label="Still open" value={t.open} />
        <Kpi label="Cancelled" value={t.cancelled} />
        <Kpi label="Expired" value={t.expired} />
      </div>

      <Panel title="By category" subtitle="Tokens issued in the period and how they ended">
        {data.by_category.length === 0 ? <Empty /> : (
          <div className="space-y-4">
            <ul className="space-y-2">
              {data.by_category.map((c) => (
                <li key={c.category_id || 'none'} className="flex items-center gap-3 text-sm">
                  <span className="w-36 truncate font-medium">{c.name}{c.prefix && <span className="ml-1 font-mono text-xs text-muted-foreground">{c.prefix}</span>}</span>
                  <div className="h-2 flex-1 rounded-full bg-secondary">
                    <div className="h-2 rounded-full" style={{ width: `${(c.issued / max) * 100}%`, background: c.color_code || '#6366f1' }} />
                  </div>
                  <span className="w-10 text-right font-semibold tabular-nums">{c.issued}</span>
                </li>
              ))}
            </ul>
            <DataTable
              rows={data.by_category}
              columns={[
                { key: 'name', label: 'Category' },
                { key: 'issued', label: 'Issued', align: 'right' },
                { key: 'consumed', label: 'Billed', align: 'right' },
                { key: 'open', label: 'Open', align: 'right' },
                { key: 'cancelled', label: 'Cancelled', align: 'right' },
                { key: 'expired', label: 'Expired', align: 'right' },
                { key: 'conversion', label: 'Billed %', align: 'right', render: (r) => `${r.conversion}%` },
              ]}
            />
          </div>
        )}
      </Panel>
    </div>
  )
}

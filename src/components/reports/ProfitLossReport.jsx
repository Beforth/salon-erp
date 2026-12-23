import { useQuery } from '@tanstack/react-query'
import { formatCurrency } from '@/lib/utils'
import { reportsService } from '@/services/reports.service'
import { AmountToggle, HIDDEN_AMOUNT, maskAmount, useAmountsShown } from '@/components/ui/amount-toggle'
import { DataTable, Empty, ExportMenu, Kpi, Panel, ReportError, ReportLoading, ShareBar } from './ReportKit'

export default function ProfitLossReport({ from, to, branchId }) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['hub-pl', from, to, branchId],
    queryFn: () => reportsService.hubProfitLoss({ start_date: from, end_date: to, branch_id: branchId || undefined }).then((r) => r.data),
  })
  // Expenses, and profit and margin (which give the expenses away), stay hidden until the eye button is pressed.
  const [shown, setShown] = useAmountsShown()
  if (isLoading) return <ReportLoading />
  if (error) return <ReportError error={error} retry={refetch} />

  const t = data.totals
  const maxExp = Math.max(1, ...data.expenses_by_category.map((e) => e.amount))
  const hide = (v) => maskAmount(shown, v)
  const money = (v) => (shown ? <span className={v < 0 ? 'font-semibold text-rose-600' : 'font-semibold'}>{formatCurrency(v)}</span> : HIDDEN_AMOUNT)
  const pct = (m) => (m == null ? '-' : shown ? `${m}%` : '••')

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <AmountToggle shown={shown} onToggle={setShown} label="expenses and profit" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Revenue" value={formatCurrency(t.revenue)} />
        <Kpi label="Expenses" value={hide(formatCurrency(t.expenses))} tone={shown && t.expenses ? 'text-amber-600' : ''} />
        <Kpi label="Profit" value={hide(formatCurrency(t.profit))} tone={!shown ? '' : t.profit < 0 ? 'text-rose-600' : 'text-emerald-600'} />
        <Kpi label="Margin" value={pct(t.margin)} hint="profit as a share of revenue" />
      </div>
      <Panel title="By branch" subtitle="Revenue from bills minus recorded expenses" action={shown ? <ExportMenu rows={data.branches.map((b) => ({ branch: b.name, bills: b.bills, revenue: b.revenue, expenses: b.expenses, profit: b.profit, margin_percent: b.margin }))} filename={`profit-loss-${from}-to-${to}`} title="Profit and loss" /> : null}>
        <DataTable
          rows={data.branches}
          rowKey={(r) => r.branch_id}
          defaultSort={{ key: 'revenue', dir: 'desc' }}
          empty="No branches to report on."
          columns={[
            { key: 'name', label: 'Branch', className: 'font-medium' },
            { key: 'bills', label: 'Bills', align: 'right' },
            { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => formatCurrency(r.revenue) },
            { key: 'expenses', label: 'Expenses', align: 'right', render: (r) => hide(formatCurrency(r.expenses)) },
            { key: 'profit', label: 'Profit', align: 'right', render: (r) => money(r.profit) },
            { key: 'margin', label: 'Margin', align: 'right', render: (r) => pct(r.margin) },
          ]}
          footer={data.branches.length > 1 ? { name: 'Total', revenue: formatCurrency(t.revenue), expenses: hide(formatCurrency(t.expenses)), profit: hide(formatCurrency(t.profit)), margin: t.margin == null ? '' : pct(t.margin) } : undefined}
        />
      </Panel>
      <Panel title="Where the money went" subtitle="Expenses by category">
        {data.expenses_by_category.length === 0 ? (
          <Empty>No expenses recorded in this period. Add them under Finance → Expenses so profit is accurate.</Empty>
        ) : (
          <ol className="space-y-3">
            {data.expenses_by_category.map((e) => (
              <li key={e.name}>
                <div className="mb-1 flex justify-between text-sm"><span>{e.name}</span><b>{hide(formatCurrency(e.amount))}</b></div>
                {shown && <ShareBar value={e.amount} max={maxExp} className="bg-amber-500" />}
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  )
}

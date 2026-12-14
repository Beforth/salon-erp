import { useState, useEffect, useMemo, Fragment } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  Loader2,
  Wallet,
  ChevronDown,
  ChevronRight,
  AlertCircle,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { SelectField } from '@/components/ui/select-field'
import { formatCurrency } from '@/lib/utils'
import { branchService } from '@/services/branch.service'
import { employeeIncentiveService } from '@/services/employeeIncentive.service'
import { confirmAction } from '@/lib/dialogs'

const PAGE_SIZES = [10, 25, 30]

const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  value: i + 1,
  label: new Date(2000, i).toLocaleString('default', { month: 'long' }),
}))

const YEARS = (() => {
  const now = new Date().getFullYear()
  const out = []
  for (let y = now - 1; y <= now + 1; y += 1) out.push(y)
  return out
})()

export function priorityLabel(p, targetMet) {
  if (p === 1 || targetMet) return { text: 'Target met', tone: 'bg-emerald-100 text-emerald-800' }
  if (p === 2) return { text: 'Star tier', tone: 'bg-blue-100 text-blue-800' }
  if (p === 3) return { text: 'Daily earnings', tone: 'bg-amber-100 text-amber-800' }
  return { text: 'Below target', tone: 'bg-gray-100 text-gray-700' }
}

export function monthYearFromDate(dateStr) {
  if (!dateStr) return null
  const [y, m] = dateStr.split('-').map(Number)
  if (!y || !m) return null
  return { year: y, month: m }
}

const shortDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** "03 Nov 2026 to 09 Nov 2026", or one date when from and to are the same day. */
export function rangeLabel(from, to) {
  if (!from || !to) return ''
  return from === to ? shortDate(from) : `${shortDate(from)} to ${shortDate(to)}`
}

/** True when from..to is exactly one whole calendar month. */
export function isWholeMonth(from, to) {
  if (!from || !to || from.slice(0, 7) !== to.slice(0, 7) || !from.endsWith('-01')) return false
  const [y, m] = to.split('-').map(Number)
  return Number(to.slice(8)) === new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export function monthLabel(year, month) {
  return new Date(year, month - 1).toLocaleString('default', { month: 'long', year: 'numeric' })
}

/**
 * Staff monthly incentives (P1/P2/P3 + punctuality).
 * When `embedded`, year/month/branch come from props; otherwise internal selectors are shown.
 */
export default function StaffIncentivesSection({
  year: controlledYear,
  month: controlledMonth,
  branchId: controlledBranchId = '',
  employeeId = '',
  embedded = false,
  showOwnerActions = false,
  showBranchFilter = true,
  id,
  title = 'Staff Incentives',
  description,
  multiMonthNote,
  startDate = '',
  endDate = '',
}) {
  const queryClient = useQueryClient()
  const today = new Date()
  const [internalYear, setInternalYear] = useState(today.getFullYear())
  const [internalMonth, setInternalMonth] = useState(today.getMonth() + 1)
  const [internalBranchId, setInternalBranchId] = useState('')
  const [expanded, setExpanded] = useState({})
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  const year = embedded ? controlledYear : internalYear
  const month = embedded ? controlledMonth : internalMonth
  const branchId = embedded ? (controlledBranchId || '') : internalBranchId
  // With from/to dates every figure below is for those days only.
  const hasRange = !!(startDate && endDate)
  const periodText = hasRange ? rangeLabel(startDate, endDate) : monthLabel(year, month)
  const periodWord = hasRange ? 'in these dates' : 'this month'
  // Paying out is per calendar month, so it is offered only when the dates are one whole month.
  const canPayFromHere = !hasRange || isWholeMonth(startDate, endDate)

  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches({ is_active: 'true' }),
    enabled: !embedded && showBranchFilter,
  })
  const branches = branchesData?.data || []

  const queryKey = useMemo(
    () => ['employee-incentives', { year, month, branchId: branchId || null, startDate, endDate }],
    [year, month, branchId, startDate, endDate]
  )

  const { data, isLoading } = useQuery({
    queryKey,
    queryFn: () =>
      employeeIncentiveService.list({
        year,
        month,
        ...(startDate && endDate ? { start_date: startDate, end_date: endDate } : {}),
        ...(branchId ? { branchId } : {}),
      }),
    enabled: !!year && !!month,
  })

  const allRows = Array.isArray(data?.data) ? data.data : []
  const rows = useMemo(() => {
    const list = employeeId ? allRows.filter((r) => r.employee_id === employeeId) : allRows
    // Highest payout first, so the people with an incentive are at the top; then by name.
    return [...list].sort((a, b) => Number(b.total_incentive || 0) - Number(a.total_incentive || 0) || String(a.full_name).localeCompare(String(b.full_name)))
  }, [allRows, employeeId])

  useEffect(() => { setPage(1) }, [year, month, branchId, employeeId])
  const pages = Math.max(1, Math.ceil(rows.length / pageSize))
  const currentPage = Math.min(page, pages)
  const pageRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const scope = { ...(branchId ? { branchId } : {}), ...(employeeId ? { employeeIds: [employeeId] } : {}) }

  const disburseMutation = useMutation({
    mutationFn: () => employeeIncentiveService.disburse({ year, month, ...scope }),
    onSuccess: (resp) => {
      const results = resp?.data?.results || []
      const ok = results.filter((r) => r.status === 'disbursed').length
      const skipped = results.length - ok
      toast.success(
        `Paid ${ok} employee(s)${skipped ? ` (${skipped} with nothing to pay were skipped)` : ''}`
      )
      queryClient.invalidateQueries({ queryKey })
      queryClient.invalidateQueries({ queryKey: ['expenses'] })
    },
    onError: (e) => toast.error(e?.response?.data?.message || 'Could not record the payment'),
  })

  const totals = useMemo(() => {
    let revenue = 0
    let stars = 0
    let target = 0
    let monthlyStar = 0
    let daily = 0
    let punctuality = 0
    let female = 0
    let total = 0
    for (const r of rows) {
      revenue += Number(r.service_revenue || 0)
      stars += Number(r.total_stars || 0)
      target += Number(r.target_incentive || 0)
      monthlyStar += Number(r.monthly_star_incentive || 0)
      daily += Number(r.daily_incentive || 0) + Number(r.daily_star_incentive || 0)
      punctuality += Number(r.punctuality_amount || 0)
      female += Number(r.female_incentive || 0)
      total += Number(r.total_incentive || 0)
    }
    return { revenue, stars, target, monthlyStar, daily, punctuality, female, total }
  }, [rows])


  const toPay = rows.filter((r) => !r.disbursed_at && Number(r.total_incentive || 0) > 0)
  const toPayAmount = toPay.reduce((sum, r) => sum + Number(r.total_incentive || 0), 0)
  const nextStep = rows.length === 0 ? null
    : toPay.length ? `${toPay.length} employee(s) still to be paid: ${formatCurrency(toPayAmount)}. Amounts follow the bills and attendance as they are now.`
      : 'Everyone with an incentive has been paid.'

  const defaultDescription = hasRange
    ? `Earnings, stars and incentives of ${periodText} only.`
    : 'Per-employee monthly incentive computed from bills, attendance, and the branch incentive config.'

  return (
    <Card id={id}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-base">{title}</CardTitle>
              <span className="inline-flex items-center rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary">{periodText}</span>
              {showOwnerActions && multiMonthNote && (
                <span title={typeof multiMonthNote === 'string' ? multiMonthNote : undefined} aria-label="About these dates" className="cursor-help text-muted-foreground hover:text-foreground">
                  <AlertCircle className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
            {showOwnerActions && !hasRange && (
              <CardDescription className="mt-1">{description ?? defaultDescription}</CardDescription>
            )}
          </div>
          {embedded && showOwnerActions && rows.length > 0 && (
            <div className="flex shrink-0 items-center gap-3">
              <p className="max-w-[260px] text-right text-xs leading-snug text-muted-foreground" title={canPayFromHere ? nextStep : undefined}>
                {canPayFromHere
                  ? (toPay.length ? <><span className="font-semibold text-foreground">{toPay.length} to pay</span> · {formatCurrency(toPayAmount)}</> : 'Everyone with an incentive is paid.')
                  : `Paid per whole month: pick all of ${monthLabel(year, month)} in the dates to mark it as paid.`}
              </p>
              {canPayFromHere && (
                <Button
                  size="sm"
                  onClick={async () => {
                    if (await confirmAction(`Record ${formatCurrency(toPayAmount)} as paid in cash to ${toPay.length} employee(s) for ${monthLabel(year, month)}? This adds expense entries and cannot be undone here.`)) {
                      disburseMutation.mutate()
                    }
                  }}
                  disabled={toPay.length === 0 || disburseMutation.isPending}
                >
                  <Wallet className="mr-1 h-3 w-3" /> Mark as paid
                </Button>
              )}
            </div>
          )}
          {!embedded && (
            <div className="flex items-center gap-3 flex-wrap">
              <div>
                <Label className="text-xs">Year</Label>
                <SearchableSelect
                  options={YEARS.map((y) => ({ value: String(y), label: String(y) }))}
                  value={String(year)}
                  onChange={(v) => setInternalYear(Number(v))}
                  triggerClassName="w-[110px]"
                />
              </div>
              <div>
                <Label className="text-xs">Month</Label>
                <SearchableSelect
                  options={MONTHS.map((m) => ({ value: String(m.value), label: m.label }))}
                  value={String(month)}
                  onChange={(v) => setInternalMonth(Number(v))}
                  triggerClassName="w-[140px]"
                />
              </div>
              {showBranchFilter && (
                <div>
                  <Label className="text-xs">Branch</Label>
                  <SearchableSelect
                    options={[
                      { value: 'all', label: 'All branches' },
                      ...branches.map((b) => ({ value: b.branch_id || b.id, label: b.name })),
                    ]}
                    value={branchId || 'all'}
                    onChange={(v) => setInternalBranchId(v === 'all' ? '' : v)}
                    triggerClassName="w-[180px]"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </CardHeader>
      <CardContent>

        <div className="mb-4 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(130px,1fr))]">
          <div className="rounded-lg border bg-muted/20 px-3 py-2.5">
            <div className="text-xs font-medium text-muted-foreground">Target bonus</div>
            <div className="mt-0.5 whitespace-nowrap text-base font-semibold tabular-nums">{formatCurrency(totals.target)}</div>
          </div>
          <div className="rounded-lg border bg-muted/20 px-3 py-2.5">
            <div className="text-xs font-medium text-muted-foreground">Star bonus</div>
            <div className="mt-0.5 whitespace-nowrap text-base font-semibold tabular-nums">{formatCurrency(totals.monthlyStar)}</div>
          </div>
          <div className="rounded-lg border bg-muted/20 px-3 py-2.5">
            <div className="text-xs font-medium text-muted-foreground">Daily bonus</div>
            <div className="mt-0.5 whitespace-nowrap text-base font-semibold tabular-nums">{formatCurrency(totals.daily)}</div>
          </div>
          <div className="rounded-lg border bg-muted/20 px-3 py-2.5">
            <div className="text-xs font-medium text-muted-foreground">Punctuality</div>
            <div className="mt-0.5 whitespace-nowrap text-base font-semibold tabular-nums">{formatCurrency(totals.punctuality)}</div>
          </div>
          {totals.female > 0 && (
            <div className="rounded-lg border bg-muted/20 px-3 py-2.5">
              <div className="text-xs font-medium text-muted-foreground">Female add-ons</div>
              <div className="mt-0.5 whitespace-nowrap text-base font-semibold tabular-nums">{formatCurrency(totals.female)}</div>
            </div>
          )}
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2.5">
            <div className="text-xs font-medium text-muted-foreground">Total payout</div>
            <div className="mt-0.5 whitespace-nowrap text-base font-bold tabular-nums text-primary">{formatCurrency(totals.total)}</div>
          </div>
        </div>

        {!embedded && showOwnerActions && rows.length > 0 && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-gray-50 p-3">
            <p className="text-sm text-gray-700">{canPayFromHere ? nextStep : `Incentives are paid per whole month. To mark ${monthLabel(year, month)} as paid, pick the full month in the dates.`}</p>
            <div className="flex flex-wrap items-center gap-2">
              {canPayFromHere && <Button
                size="sm"
                onClick={async () => {
                  if (await confirmAction(`Record ${formatCurrency(toPayAmount)} as paid in cash to ${toPay.length} employee(s) for ${monthLabel(year, month)}? This adds expense entries and cannot be undone here.`)) {
                    disburseMutation.mutate()
                  }
                }}
                disabled={toPay.length === 0 || disburseMutation.isPending}
              >
                <Wallet className="mr-1 h-3 w-3" /> Mark as paid
              </Button>}
            </div>
          </div>
        )}

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : rows.length === 0 ? (
          <div className="text-center text-gray-500 py-8 text-sm">
            {employeeId
              ? `No staff incentive data for this employee for ${periodText} (base salary may not be configured).`
              : 'No employees with base salary configured. Set a base salary on the staff form to include an employee in incentive computation.'}
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border">
            <Table className="[&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-wide [&_th]:text-muted-foreground [&_thead]:bg-muted/50">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8"></TableHead>
                  <TableHead>Employee</TableHead>
                  <TableHead className="text-right">Earnings</TableHead>
                  <TableHead className="text-right">Stars</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Performance</TableHead>
                  <TableHead className="text-right">Attendance</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead>Payment</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((r) => {
                  const open = !!expanded[r.employee_id]
                  const lab = priorityLabel(r.priority_applied, r.target_met)
                  const attendanceBonus = Number(r.punctuality_amount || 0) + Number(r.female_incentive || 0)
                  return (
                    <Fragment key={r.employee_id}>
                      <TableRow
                        className={`cursor-pointer hover:bg-muted/40 ${Number(r.total_incentive || 0) > 0 ? '' : 'text-muted-foreground'}`}
                        onClick={() =>
                          setExpanded((s) => ({ ...s, [r.employee_id]: !s[r.employee_id] }))
                        }
                      >
                        <TableCell>
                          {open ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                        </TableCell>
                        <TableCell className="max-w-[240px]">
                          <div className="font-medium text-foreground">{r.full_name}</div>
                          <div className="truncate text-xs text-muted-foreground" title={r.branch_name || undefined}>{r.branch_name}</div>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(r.service_revenue)}</TableCell>
                        <TableCell className="text-right">{Math.round(Number(r.total_stars || 0))}</TableCell>
                        <TableCell>
                          <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${lab.tone}`}>
                            {lab.text}
                          </span>
                        </TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(r.monthly_amount)}</TableCell>
                        <TableCell className="text-right tabular-nums">{formatCurrency(attendanceBonus)}</TableCell>
                        <TableCell className={`text-right font-semibold tabular-nums ${Number(r.total_incentive || 0) > 0 ? 'text-foreground' : ''}`}>
                          {formatCurrency(r.total_incentive)}
                        </TableCell>
                        <TableCell>
                          {r.disbursed_at ? (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">Paid</span>
                          ) : Number(r.total_incentive || 0) > 0 ? (
                            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">To pay</span>
                          ) : (
                            <span className="text-xs text-muted-foreground">Nothing due</span>
                          )}
                        </TableCell>
                      </TableRow>

                      {open && (
                        <TableRow>
                          <TableCell colSpan={9} className="bg-gray-50">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 py-3 px-2">
                              <div>
                                <div className="text-sm font-semibold mb-2">Target &amp; stars <span className="font-normal text-gray-500">· {periodText}</span></div>
                                <ul className="text-xs space-y-1 text-gray-700">
                                  <li>
                                    Stars earned {periodWord}:{' '}
                                    <strong>{Math.round(Number(r.total_stars || 0))}</strong>
                                    {' '}({r.service_count || 0} service{(r.service_count || 0) === 1 ? '' : 's'})
                                  </li>
                                  <li>
                                    Salary: <strong>{formatCurrency(r.base_salary)}</strong>
                                  </li>
                                  <li>
                                    Monthly target: <strong>{formatCurrency(r.target_amount ?? r.p1_threshold)}</strong>
                                    {' '}({r.target_met ? 'met' : 'not met'})
                                  </li>
                                  <li>Target bonus (10% of target): <strong>{formatCurrency(r.target_incentive || 0)}</strong></li>
                                  <li>
                                    Monthly star bonus:{' '}
                                    {r.monthly_star_tier || r.p2_tier_matched ? (
                                      <span className="text-blue-700">
                                        ≥{(r.monthly_star_tier || r.p2_tier_matched).minStars} stars →{' '}
                                        {((r.monthly_star_tier || r.p2_tier_matched).rate * 100).toFixed(0)}% ={' '}
                                        <strong>{formatCurrency(r.monthly_star_incentive || 0)}</strong>
                                      </span>
                                    ) : Number(r.total_stars || 0) > 0 ? (
                                      <span className="text-gray-500">
                                        No tier yet ({Math.round(Number(r.total_stars))} stars
                                        {!r.target_met ? ' — monthly star % applies only after target is met' : ''}
                                        {' '}· tiers from ≥450 stars/month)
                                      </span>
                                    ) : (
                                      <span className="text-gray-500">No stars recorded {periodWord} yet</span>
                                    )}
                                  </li>
                                  <li>Effective salary for daily threshold: {formatCurrency(r.effective_salary ?? 0)}</li>
                                  <li>Daily threshold: {formatCurrency(r.daily_threshold ?? 0)}</li>
                                </ul>
                              </div>
                              <div>
                                <div className="text-sm font-semibold mb-2">Daily incentives</div>
                                <ul className="text-xs space-y-1 text-gray-700">
                                  <li>Daily earnings bonus: <strong>{formatCurrency(r.daily_incentive || 0)}</strong></li>
                                  <li>
                                    Daily star bonus:{' '}
                                    <strong>{formatCurrency(r.daily_star_incentive || 0)}</strong>
                                    {Number(r.daily_star_incentive || 0) === 0 && Number(r.total_stars || 0) > 0 && (
                                      <span className="text-gray-500"> (tiers from ≥15 stars/day)</span>
                                    )}
                                  </li>
                                  <li>Qualifying days: {r.daily_qualifying_days ?? r.p3_days_qualifying ?? 0}</li>
                                </ul>
                                {(r.daily_breakdown || []).length > 0 && (
                                  <ul className="text-xs space-y-1 text-gray-600 mt-2 max-h-32 overflow-y-auto">
                                    {r.daily_breakdown.map((d) => (
                                      <li key={d.date}>
                                        {d.date}: {formatCurrency(d.earnings)} / {d.stars}★ → {formatCurrency((d.daily_incentive || 0) + (d.daily_star_incentive || 0))}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                              <div>
                                <div className="text-sm font-semibold mb-2">Punctuality rewards</div>
                                {r.punctuality_breakdown && r.punctuality_breakdown.length > 0 ? (
                                  <ul className="text-xs space-y-1 text-gray-700 mb-2">
                                    {r.punctuality_breakdown.map((t, i) => (
                                      <li key={i}>
                                        {t.label ?? (t.arrival_time ? `By ${t.arrival_time}` : `≥${t.minutes_early} min early`)}
                                        {t.gender && t.gender !== 'all' ? ` (${t.gender} only)` : ''} → ₹{t.amount}{' '}
                                        × {t.days} day(s) = <strong>{formatCurrency(t.total)}</strong>
                                      </li>
                                    ))}
                                  </ul>
                                ) : (
                                  <p className="text-xs text-gray-500 mb-2">No punctuality bonus</p>
                                )}
                                {r.female_breakdown && r.female_breakdown.length > 0 ? (
                                  <ul className="text-xs space-y-1 text-gray-700">
                                    {r.female_breakdown.map((t, i) => (
                                      <li key={i}>
                                        {t.label}: {t.days} day(s) = <strong>{formatCurrency(t.total)}</strong>
                                      </li>
                                    ))}
                                  </ul>
                                ) : null}
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  )
                })}
              </TableBody>
            </Table>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t p-3 text-sm">
              <div className="flex items-center gap-2 text-gray-500">
                <span>Records per page</span>
                <SelectField
                  className="h-8 w-20 rounded-md border bg-white px-2 text-xs"
                  aria-label="Records per page"
                  value={String(pageSize)}
                  onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}
                >
                  {PAGE_SIZES.map((n) => <option key={n} value={String(n)}>{n}</option>)}
                </SelectField>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-gray-500">Page {currentPage} of {pages} ({rows.length} employees)</span>
                <Button size="sm" variant="outline" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>Previous</Button>
                <Button size="sm" variant="outline" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}>Next</Button>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

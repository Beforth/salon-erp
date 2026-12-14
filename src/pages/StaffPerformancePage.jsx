import React, { useState, useMemo, useEffect } from 'react'
import { Navigate, useNavigate, useLocation } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { reportsService } from '@/services/reports.service'
import { useFilterParams, buildReturnTo } from '@/hooks/useFilterParams'
import { branchService } from '@/services/branch.service'
import { userService } from '@/services/user.service'
import { incentiveService } from '@/services/incentive.service'
import { employeeIncentiveService } from '@/services/employeeIncentive.service'
import StaffIncentivesSection, { monthYearFromDate, rangeLabel } from '@/components/StaffIncentivesSection'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Pager, usePaged } from '@/components/ui/pager'
import { useFitRows } from '@/hooks/useFitRows'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { formatCurrency } from '@/lib/utils'
import { TrendingUp, Calendar, Loader2, Star, Pencil, Check, X, Users, IndianRupee, Target, Clock, ChevronLeft, ChevronRight, ChevronDown, Download, ShoppingBag, Scissors, Wallet } from 'lucide-react'
import { MultiBarChart } from '@/components/charts'
import { BranchColorDot } from '@/components/ui/branch-color-dot'
import { toast } from 'sonner'
import { PagedBody } from '@/components/ui/pager'
import BillPreviewDialog from '@/components/BillPreviewDialog'
import { SelectField } from '@/components/ui/select-field'
import { useCan } from '@/lib/permissions'
import { rangeFor } from '@/components/reports/reportRange'

function getDefaultDateRange() {
  const { from, to } = rangeFor('month') // this month so far, India calendar days
  return { start_date: from, end_date: to }
}


/** One figure card, the same everywhere on this page: icon, label, value and an optional line under it. */
function Kpi({ icon: Icon, label, value, hint, tone = '', iconTone = 'text-primary', onClick, action, children }) {
  const body = (
    <CardContent className="p-4">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1.5">{Icon && <Icon className={`h-3.5 w-3.5 shrink-0 ${iconTone}`} />}<span className="truncate">{label}</span></span>
        {action}
      </div>
      {value != null && <div className={`mt-1 whitespace-nowrap text-lg font-bold tabular-nums 2xl:text-xl ${tone}`}>{value}</div>}
      {hint && <div className="mt-0.5 text-xs leading-snug text-muted-foreground">{hint}</div>}
      {children}
    </CardContent>
  )
  return onClick
    ? <Card role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => { if (e.key === 'Enter') onClick() }} className="cursor-pointer transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{body}</Card>
    : <Card>{body}</Card>
}

function StaffPerformancePage() {
  const { user } = useSelector((state) => state.auth)
  const isOwner = user?.role === 'owner' || user?.role === 'developer'
  const can = useCan()
  const canAccessPage = can('staff_performance.view')
  const canSeeFinancials = user?.role !== 'employee'
  const showServiceEarningsCard = user?.role !== 'manager' && user?.role !== 'cashier'
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const location = useLocation()
  // Bills open in a modal here instead of leaving the page. Managers see each service on its own line by default.
  const [previewBill, setPreviewBill] = useState(null)
  const [dailyView, setDailyView] = useState(() => localStorage.getItem('staffPerf.dailyView') || (user?.role === 'manager' ? 'list' : 'chips'))
  const pickView = (v) => { setDailyView(v); localStorage.setItem('staffPerf.dailyView', v) }
  const openBill = (id) => { if (id) setPreviewBill(id) }

  const defaultRange = useMemo(getDefaultDateRange, [])
  // Everything the user picks lives in the URL, so a reload or a shared link shows the same screen.
  // Dates default to '' here and fall back to the default range below, so a picked date is always written to the URL
  // (the default range moves every day, and would otherwise be dropped from the link).
  const [filters, setFilters] = useFilterParams({
    mode: 'range',
    startDate: '',
    endDate: '',
    singleDate: '',
    branch: '',
    employee: '',
    focus: '',
    all: '', // '1' = the user chose All employees (otherwise the first employee opens)
  })
  const filterMode = filters.mode
  const startDate = filters.startDate || defaultRange.start_date
  const endDate = filters.endDate || defaultRange.end_date
  const singleDate = filters.singleDate || defaultRange.end_date
  const selectedBranch = filters.branch
  const selectedEmployee = filters.employee
  const activeEmployeeId = filters.focus || null
  // One call per change (router updates are not queued), and the dates in use are pinned into the link with it.
  const update = (changes) => setFilters({ startDate, endDate, singleDate, ...changes })
  const setFilterMode = (v) => update({ mode: v })
  const setStartDate = (v) => update({ startDate: v })
  const setEndDate = (v) => update({ endDate: v })
  const setSingleDate = (v) => update({ singleDate: v })
  const setSelectedBranch = (v) => update({ branch: v })
  const setActiveEmployeeId = (v) => update({ focus: v || '' })
  const [editingGoal, setEditingGoal] = useState(false)
  const [goalValue, setGoalValue] = useState('')
  const [matrixPage, setMatrixPage] = useState(1)
  const [matrixPageSize, setMatrixPageSize] = useState(10)
  const [expandedIncentiveEmp, setExpandedIncentiveEmp] = useState(null)
  const [expandedBills, setExpandedBills] = useState(new Set())

  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches({ is_active: 'true' }),
    enabled: isOwner,
  })

  const branches = branchesData?.data || []

  // For non-owners, lock branch to their own
  const effectiveBranch = isOwner ? selectedBranch : (user?.branchId || '')

  const { data: branchEmployeesData } = useQuery({
    queryKey: ['branch-employees', effectiveBranch],
    queryFn: () => branchService.getBranchEmployees(effectiveBranch),
    enabled: canAccessPage && !!effectiveBranch,
  })

  const branchEmployees = branchEmployeesData?.data || []

  const effectiveStart = filterMode === 'single' ? singleDate : startDate
  const effectiveEnd = filterMode === 'single' ? singleDate : endDate

  const staffIncentivePeriod = useMemo(() => monthYearFromDate(effectiveEnd), [effectiveEnd])
  const spansMultipleMonths = useMemo(() => {
    const start = monthYearFromDate(effectiveStart)
    const end = monthYearFromDate(effectiveEnd)
    if (!start || !end) return false
    return start.year !== end.year || start.month !== end.month
  }, [effectiveStart, effectiveEnd])

  const { data: performanceData, isLoading } = useQuery({
    queryKey: ['staff-performance', effectiveStart, effectiveEnd, effectiveBranch, selectedEmployee],
    queryFn: () =>
      reportsService.getEmployeePerformance({
        start_date: effectiveStart,
        end_date: effectiveEnd,
        branch_id: effectiveBranch || undefined,
        employee_id: selectedEmployee || undefined,
        // All rows once; the "Services by time" table is paged on screen, so turning a page makes no request.
        page: 1,
        page_size: 10000,
      }),
    enabled: canAccessPage && !!effectiveStart && !!effectiveEnd,
  })

  const starGoalMutation = useMutation({
    mutationFn: ({ id, goal }) => userService.updateStarGoal(id, goal),
    onSuccess: () => {
      toast.success('Star goal updated')
      queryClient.invalidateQueries({ queryKey: ['staff-performance'] })
      setEditingGoal(false)
    },
    onError: () => {
      toast.error('Failed to update star goal')
    },
  })

  // Incentive report query — reuses the same date range & branch filters
  const { data: incentiveReportData, isLoading: incentiveLoading } = useQuery({
    // Everyone's figures once for the dates and branch: picking an employee only narrows what is shown (below),
    // so it does not ask the server again.
    queryKey: ['incentive-report', { start: effectiveStart, end: effectiveEnd, branch: effectiveBranch }],
    queryFn: () => incentiveService.getReport({
      start_date: effectiveStart || undefined,
      end_date: effectiveEnd || undefined,
      branch_id: effectiveBranch || undefined,
    }),
    enabled: canSeeFinancials && !!effectiveStart && !!effectiveEnd,
  })

  const { data: staffIncentiveData } = useQuery({
    // Only the selected dates, keyed like StaffIncentivesSection so both share one request.
    queryKey: ['employee-incentives', {
      year: staffIncentivePeriod?.year,
      month: staffIncentivePeriod?.month,
      branchId: effectiveBranch || null,
      startDate: effectiveStart,
      endDate: effectiveEnd,
    }],
    queryFn: () =>
      employeeIncentiveService.list({
        year: staffIncentivePeriod.year,
        month: staffIncentivePeriod.month,
        ...(effectiveStart && effectiveEnd ? { start_date: effectiveStart, end_date: effectiveEnd } : {}),
        ...(effectiveBranch ? { branchId: effectiveBranch } : {}),
      }),
    enabled: canSeeFinancials && !!staffIncentivePeriod,
  })
  const staffIncentiveRows = Array.isArray(staffIncentiveData?.data) ? staffIncentiveData.data : []
  const staffIncentiveByEmployee = useMemo(() => {
    const map = new Map()
    for (const row of staffIncentiveRows) {
      map.set(row.employee_id, row)
    }
    return map
  }, [staffIncentiveRows])
  const staffIncentiveTotal = useMemo(
    () => staffIncentiveRows.reduce((s, r) => s + Number(r.total_incentive || 0), 0),
    [staffIncentiveRows]
  )
  const incentiveReport = incentiveReportData?.data || incentiveReportData || {}
  const incentiveByEmployeeAll = incentiveReport.by_employee || []

  const handleBranchChange = (branchId) => {
    update({ branch: branchId, employee: '', focus: '' })
  }

  const employees = performanceData?.data?.employees || []
  const globalGoal = performanceData?.data?.global_monthly_star_goal || 100
  const isSingleDay = performanceData?.data?.is_single_day === true
  const dailyTimeline = performanceData?.data?.daily_timeline || []

  // The list carries only per-day totals; the services behind each day load for the selected employee only.
  const { data: employeeDetailData } = useQuery({
    queryKey: ['staff-performance-detail', activeEmployeeId, effectiveStart, effectiveEnd, effectiveBranch],
    queryFn: () =>
      reportsService.getEmployeePerformance({
        start_date: effectiveStart,
        end_date: effectiveEnd,
        branch_id: effectiveBranch || undefined,
        employee_id: activeEmployeeId,
        include_services: true,
        page: 1,
        page_size: 1,
      }),
    enabled: canAccessPage && !!activeEmployeeId && !!effectiveStart && !!effectiveEnd,
  })
  const detailBreakdown = employeeDetailData?.data?.employees?.find((e) => e.employee_id === activeEmployeeId)?.daily_breakdown

  const activeEmployee = useMemo(() => {
    if (!activeEmployeeId) return null
    const base = employees.find((e) => e.employee_id === activeEmployeeId)
    if (!base) return null
    return detailBreakdown ? { ...base, daily_breakdown: detailBreakdown } : base
  }, [activeEmployeeId, employees, detailBreakdown])

  // Filter incentive data by selected employee pill
  const incentiveByEmployee = useMemo(() => {
    if (!activeEmployeeId) return incentiveByEmployeeAll
    return incentiveByEmployeeAll.filter((e) => e.employee_id === activeEmployeeId)
  }, [activeEmployeeId, incentiveByEmployeeAll])

  const incentiveSummary = useMemo(() => {
    if (!activeEmployeeId) return incentiveReport.summary || {}
    return {
      total_sales: incentiveByEmployee.reduce((s, e) => s + (e.total_sales || 0), 0),
      total_incentive: incentiveByEmployee.reduce((s, e) => s + (e.total_incentive || 0), 0),
      record_count: incentiveByEmployee.reduce((s, e) => s + (e.records?.length || 0), 0),
    }
  }, [activeEmployeeId, incentiveByEmployee, incentiveReport])

  // Compute totals for overview
  const totals = useMemo(() => {
    if (!employees.length) return null
    return {
      services: employees.reduce((s, e) => s + e.services_completed, 0),
      stars: employees.reduce((s, e) => s + e.star_points, 0),
      earnings: employees.reduce((s, e) => s + (e.revenue_generated - (e.product_incentives || 0)), 0),
      productSales: employees.reduce((s, e) => s + (e.product_sales || 0), 0),
      productIncentives: employees.reduce((s, e) => s + (e.product_incentives || 0), 0),
      staffIncentives: staffIncentiveRows.reduce((s, r) => s + Number(r.total_incentive || 0), 0),
    }
  }, [employees, staffIncentiveRows])

  // For single day + selected employee: that day's services sorted by time
  const singleDayServicesByTime = useMemo(() => {
    if (!isSingleDay || !activeEmployee?.daily_breakdown?.length) return []
    const dayData = activeEmployee.daily_breakdown.find((d) => d.date === effectiveStart)
    if (!dayData?.services?.length) return []
    return [...dayData.services].sort((a, b) => (a.time || '').localeCompare(b.time || ''))
  }, [isSingleDay, activeEmployee, effectiveStart])

  // Single-day matrix: the backend returns every row (grouped by bill_item_id); this page of them is shown.
  const matrixTotal = dailyTimeline.length
  const matrixTotalPages = Math.max(1, Math.ceil(matrixTotal / matrixPageSize))
  const matrixPageSafe = Math.min(matrixPage, matrixTotalPages)
  const singleDayMatrix = useMemo(
    () => (isSingleDay ? dailyTimeline.slice((matrixPageSafe - 1) * matrixPageSize, matrixPageSafe * matrixPageSize) : []),
    [isSingleDay, dailyTimeline, matrixPageSafe, matrixPageSize]
  )

  const toggleBill = (billNumber) => {
    setExpandedBills((prev) => {
      const next = new Set(prev)
      if (next.has(billNumber)) next.delete(billNumber)
      else next.add(billNumber)
      return next
    })
  }

  // Group matrix rows by bill_number for collapsed display
  const groupedMatrix = useMemo(() => {
    if (!singleDayMatrix.length) return []
    const groups = []
    const groupMap = new Map()
    for (const row of singleDayMatrix) {
      const key = row.bill_number || row.book_number || `_single_${groups.length}`
      if (!groupMap.has(key)) {
        const group = { billNumber: key, rows: [], time: row.time, bill_id: row.bill_id }
        groupMap.set(key, group)
        groups.push(group)
      }
      groupMap.get(key).rows.push(row)
    }
    // Compute summed amounts per employee per group
    for (const group of groups) {
      const summedAmounts = {}
      for (const row of group.rows) {
        if (row.amounts) {
          for (const [empId, amt] of Object.entries(row.amounts)) {
            if (amt != null) summedAmounts[empId] = (summedAmounts[empId] || 0) + amt
          }
        }
      }
      group.summedAmounts = summedAmounts
    }
    return groups
  }, [singleDayMatrix])

  // Compute column totals for the current page
  const matrixColumnTotals = useMemo(() => {
    const totals = {}
    for (const row of singleDayMatrix) {
      if (row.amounts) {
        for (const [empId, amt] of Object.entries(row.amounts)) {
          if (amt != null) totals[empId] = (totals[empId] || 0) + amt
        }
      }
    }
    return totals
  }, [singleDayMatrix])

  useEffect(() => {
    setMatrixPage(1)
    setExpandedBills(new Set())
  }, [effectiveStart, matrixPageSize])

  const handleDownloadServicesByTimeCsv = async () => {
    try {
      const { data } = await reportsService.getEmployeePerformance({
        start_date: effectiveStart,
        end_date: effectiveEnd,
        branch_id: selectedBranch || undefined,
        employee_id: selectedEmployee || undefined,
        page: 1,
        page_size: 10000,
      })
      const empList = data?.employees || []
      const rows = data?.daily_timeline || []
      const escapeCsv = (v) => {
        const s = v == null ? '' : String(v)
        if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
        return s
      }
      const header = ['Service', 'Type', 'Time', 'Bill #', ...empList.map((e) => e.employee_name)]
      const csvRows = [header.map(escapeCsv).join(',')]
      for (const row of rows) {
        const amounts = row.amounts || {}
        csvRows.push([
          escapeCsv(row.service_name),
          escapeCsv(row.item_type || 'service'),
          escapeCsv(row.time),
          escapeCsv(row.bill_number || row.book_number || ''),
          ...empList.map((emp) => escapeCsv(amounts[emp.employee_id] ?? '')),
        ].join(','))
      }
      const csv = csvRows.join('\r\n')
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `services-by-time-${effectiveStart}.csv`
      a.click()
      URL.revokeObjectURL(url)
      toast.success('CSV downloaded')
    } catch (err) {
      toast.error(err.response?.data?.error?.message || 'Failed to download CSV')
    }
  }

  const [detailTab, setDetailTab] = useState('services')
  const [overviewTab, setOverviewTab] = useState('performance')
  const topEarning = Math.max(1, ...employees.map((e) => e.revenue_generated - (e.product_incentives || 0)))
  const fit = useFitRows({ rowHeight: 52 })
  const perfPaged = usePaged(employees, fit.pageSize ?? 10)
  const hasIncentives = canSeeFinancials || isOwner
  const overviewTabs = () => [
    ['performance', 'Performance'],
    ...(isSingleDay ? [['matrix', 'Day matrix']] : []),
    ...(canSeeFinancials ? [['product', 'Product incentives']] : []),
    ...(isOwner && staffIncentivePeriod ? [['staff', 'Staff incentives']] : []),
  ]
  // Day matrix cell: a chip, blue when one person did the service, amber when it was split between staff
  const matrixChip = (amounts, empId) => {
    const v = amounts?.[empId]
    if (v == null) return null
    const split = Object.values(amounts).filter((x) => x != null).length > 1
    return (
      <span className={`inline-block rounded-md px-2 py-0.5 text-sm font-medium tabular-nums ${split ? 'bg-amber-100 text-amber-800' : 'bg-blue-50 text-blue-700'}`}>
        {canSeeFinancials ? formatCurrency(v) : '✓'}
      </span>
    )
  }
  const stepEmployee = (d) => {
    if (!employees.length) return
    const i = employees.findIndex((e) => e.employee_id === activeEmployeeId)
    const next = employees[(i + d + employees.length) % employees.length] // from "All" the first step lands on the first/last person
    update({ focus: next.employee_id, all: '' })
  }
  // Open on the first employee: most visits are about one person. "All employees" stays one pick away.
  useEffect(() => {
    if (!activeEmployeeId && filters.all !== '1' && employees.length > 0) update({ focus: employees[0].employee_id })
  }, [activeEmployeeId, filters.all, employees]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
      if (document.querySelector('[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]')) return
      const t = e.target
      if (t && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) || t.closest?.('[role="tablist"], [role="radiogroup"]'))) return
      if (e.key === 'ArrowLeft') { e.preventDefault(); stepEmployee(-1) }
      else if (e.key === 'ArrowRight') { e.preventDefault(); stepEmployee(1) }
      else if (activeEmployeeId && hasIncentives && (e.key === '1' || e.key === '2')) setDetailTab(e.key === '1' ? 'services' : 'incentives')
      else if (!activeEmployeeId && ['1', '2', '3', '4'].includes(e.key)) {
        const t = overviewTabs()[Number(e.key) - 1]
        if (t) setOverviewTab(t[0])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  if (!canAccessPage) {
    return <Navigate to="/" replace />
  }

  const handleStartGoalEdit = (emp) => {
    setGoalValue(String(emp.monthly_star_goal || globalGoal))
    setEditingGoal(true)
  }

  const handleSaveGoal = () => {
    if (!activeEmployeeId) return
    const parsed = parseInt(goalValue)
    if (isNaN(parsed) || parsed < 0) {
      toast.error('Please enter a valid number')
      return
    }
    starGoalMutation.mutate({ id: activeEmployeeId, goal: parsed })
  }

  return (
    <div ref={fit.frameRef} style={fit.frameStyle} className="flex min-h-0 flex-col gap-4">
      <BillPreviewDialog billId={previewBill} returnTo={buildReturnTo(location)} onClose={() => setPreviewBill(null)} />
      {/* Title and filters share one row */}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Staff Performance</h1>
        <p className="text-sm text-muted-foreground">
          {filterMode === 'single'
            ? 'Single-day performance with time. Click a service to open its bill'
            : 'Services, stars and incentives for each employee'}
        </p>
      </div>
      <div>
        <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1">
              <Label className="block text-xs">Period</Label>
              <div role="radiogroup" aria-label="Period" className="inline-flex h-9 rounded-md border border-input bg-muted/50 p-0.5">
                {[['range', 'Date range'], ['single', 'Single date']].map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    role="radio"
                    aria-checked={filterMode === val}
                    onClick={() => setFilterMode(val)}
                    className={`rounded px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                      filterMode === val ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            {filterMode === 'range' && (
              <>
                <div>
                  <Label className="mb-1 block text-xs">From</Label>
                  <input
                    type="date"
                    className="h-9 px-3 border rounded-md border-input text-sm bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                  />
                </div>
                <div>
                  <Label className="mb-1 block text-xs">To</Label>
                  <input
                    type="date"
                    className="h-9 px-3 border rounded-md border-input text-sm bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </>
            )}
            {filterMode === 'single' && (
              <div>
                <Label className="mb-1 block text-xs">Date</Label>
                <input
                  type="date"
                  className="h-9 px-3 border rounded-md border-input text-sm bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={singleDate}
                  onChange={(e) => setSingleDate(e.target.value)}
                />
              </div>
            )}
            {isOwner && (
              <div>
                <Label className="mb-1 block text-xs">Branch</Label>
                <SelectField
                  className="h-9 px-3 border rounded-md border-input min-w-[180px] text-sm"
                  value={selectedBranch}
                  onChange={(e) => handleBranchChange(e.target.value)}
                >
                  <option value="">All Branches</option>
                  {branches.map((branch) => (
                    <option key={branch.branch_id} value={branch.branch_id}>
                      {branch.name}
                    </option>
                  ))}
                </SelectField>
              </div>
            )}
            <div>
              <Label className="mb-1 block text-xs">Employee</Label>
              <div className="flex items-center gap-1">
                <Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label="Previous employee" disabled={!activeEmployeeId} onClick={() => stepEmployee(-1)}><ChevronLeft className="h-4 w-4" /></Button>
                <SelectField
                  className="h-9 px-3 border rounded-md border-input min-w-[220px] text-sm"
                  aria-label="Employee"
                  value={activeEmployeeId || ''}
                  onChange={(e) => update({ focus: e.target.value, all: e.target.value ? '' : '1' })}
                >
                  <option value="">All employees</option>
                  {employees.map((emp) => (<option key={emp.employee_id} value={emp.employee_id}>{emp.employee_name}</option>))}
                </SelectField>
                <Button type="button" variant="outline" size="icon" className="h-9 w-9" aria-label="Next employee" disabled={employees.length < 2} onClick={() => stepEmployee(1)}><ChevronRight className="h-4 w-4" /></Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-4">
          {!activeEmployee && employees.length > 0 && (
            <>
              {totals && (
                <div
                  className={`grid grid-cols-2 gap-3 ${
                    !canSeeFinancials
                      ? 'md:grid-cols-2'
                      : showServiceEarningsCard
                        ? 'md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6'
                        : 'md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5'
                  }`}
                >
                  <Kpi icon={Scissors} label="Total services" value={totals.services} />
                  <Kpi icon={Star} iconTone="text-amber-500" label="Total stars" value={Math.round(totals.stars * 100) / 100} />
                  {canSeeFinancials && showServiceEarningsCard && (
                    <Kpi icon={Wallet} label="Service earnings" value={formatCurrency(totals.earnings)} />
                  )}
                  {canSeeFinancials && (
                    <>
                      <Kpi icon={ShoppingBag} iconTone="text-slate-500" label="Product sales" value={formatCurrency(totals.productSales)} />
                      <Kpi
                        icon={IndianRupee}
                        iconTone="text-green-600"
                        tone="text-green-700"
                        label="Product incentives"
                        value={formatCurrency(totals.productIncentives || incentiveSummary.total_incentive || 0)}
                        hint="View details →"
                        onClick={() => setOverviewTab('product')}
                      />
                      {user?.role !== 'manager' && (
                        <Kpi
                          icon={Target}
                          tone="text-primary"
                          label="Staff incentives"
                          value={formatCurrency(totals.staffIncentives || staffIncentiveTotal || 0)}
                          hint={effectiveStart && effectiveEnd ? rangeLabel(effectiveStart, effectiveEnd) : undefined}
                          onClick={isOwner ? () => setOverviewTab('staff') : undefined}
                        />
                      )}
                    </>
                  )}
                </div>
              )}

            </>
          )}

          {/* Overview tabs: one panel at a time */}
          {!activeEmployee && employees.length > 0 && (
            <div className="flex flex-wrap items-center gap-3">
              <div role="tablist" aria-label="Overview" className="inline-flex rounded-lg border bg-muted/40 p-0.5">
                {overviewTabs().map(([k, label], i) => (
                  <button key={k} type="button" role="tab" aria-selected={overviewTab === k} onClick={() => setOverviewTab(k)}
                    className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${overviewTab === k ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                    {label}<Kbd>{i + 1}</Kbd>
                  </button>
                ))}
              </div>
              {overviewTab === 'matrix' && (
                <div className="ml-auto flex items-center gap-3">
                  <span className="hidden text-xs text-muted-foreground md:inline">Click a row to open its bill</span>
                  {canSeeFinancials && (
                    <Button size="sm" onClick={handleDownloadServicesByTimeCsv}><Download className="mr-2 h-4 w-4" />Download full CSV</Button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Single-day matrix: Service | Time | Emp1 (total) | Emp2 (total) | ... — below employee chips */}
          {isSingleDay && singleDayMatrix.length > 0 && !activeEmployeeId && overviewTab === 'matrix' && (
            <Card className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
              <CardContent className="p-0">
                <div className="overflow-x-auto min-w-0 w-full" style={{ maxWidth: '100%' }}>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="min-w-[160px] w-[160px] sticky left-0 z-10 bg-white border-r shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)]">
                          Service
                        </TableHead>
                        <TableHead className="w-24 min-w-[6rem] font-mono whitespace-nowrap sticky left-[160px] z-10 bg-white border-r shadow-[2px_0_4px_-2px_rgba(0,0,0,0.1)]">
                          Time
                        </TableHead>
                      {employees.map((emp) => (
                        <TableHead
                          key={emp.employee_id}
                          className="text-right min-w-[110px] cursor-pointer hover:bg-muted/50 transition-colors"
                          onClick={() => setActiveEmployeeId(emp.employee_id)}
                          title="Click to see this employee's services by time"
                        >
                          <div className="flex items-center justify-end gap-1 font-medium">
                            {emp.branches?.map((b) => (
                              <BranchColorDot key={b.id} color={b.color_code} />
                            )) || <BranchColorDot color={emp.branch?.color_code} />}
                            {emp.employee_name}
                          </div>
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {groupedMatrix.map((group) => {
                      const isSingleRow = group.rows.length === 1
                      const isExpanded = expandedBills.has(group.billNumber)

                      if (isSingleRow) {
                        const row = group.rows[0]
                        const isProductRow = row.item_type === 'product'
                        return (
                          <TableRow
                            key={group.billNumber}
                            className={`cursor-pointer hover:bg-primary/5 ${isProductRow ? 'bg-green-50/50' : ''}`}
                            onClick={() => row.bill_id && navigate(`/bills/${row.bill_id}?returnTo=${encodeURIComponent(buildReturnTo(location))}`)}
                            title={[row.bill_number && `Bill: ${row.bill_number}`, row.book_number && `Book: ${row.book_number}`].filter(Boolean).join(' · ') || undefined}
                          >
                            <TableCell className={`font-medium sticky left-0 z-[1] border-r shadow-[2px_0_4px_-2px_rgba(0,0,0,0.05)] w-[160px] min-w-[160px] ${isProductRow ? 'bg-green-50/50' : 'bg-white'}`}>
                              <div className="flex items-center gap-1.5">
                                {isProductRow && <ShoppingBag className="h-3.5 w-3.5 text-green-600 shrink-0" />}
                                <span>{row.service_name}</span>
                              </div>
                              {isProductRow && row.sale_amount != null && (
                                <div className="text-xs text-green-600 mt-0.5">Sale: {formatCurrency(row.sale_amount)}</div>
                              )}
                            </TableCell>
                            <TableCell className={`font-mono text-sm sticky left-[160px] z-[1] border-r shadow-[2px_0_4px_-2px_rgba(0,0,0,0.05)] w-24 min-w-[6rem] ${isProductRow ? 'bg-green-50/50' : 'bg-white'}`}>
                              {row.time}
                            </TableCell>
                            {employees.map((emp) => (
                              <TableCell key={emp.employee_id} className="text-right">
                                {matrixChip(row.amounts, emp.employee_id)}
                              </TableCell>
                            ))}
                          </TableRow>
                        )
                      }

                      // Multi-service group: parent + collapsible children
                      return (
                        <React.Fragment key={group.billNumber}>
                          <TableRow
                            className="cursor-pointer hover:bg-primary/5 bg-muted/40"
                            onClick={(e) => { e.stopPropagation(); toggleBill(group.billNumber) }}
                          >
                            <TableCell className="font-medium sticky left-0 z-[1] border-r shadow-[2px_0_4px_-2px_rgba(0,0,0,0.05)] w-[160px] min-w-[160px] bg-muted/40">
                              <div className="flex items-center gap-1.5">
                                {isExpanded ? <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />}
                                <span>{group.rows.length} services</span>
                              </div>
                            </TableCell>
                            <TableCell className="font-mono text-sm sticky left-[160px] z-[1] border-r shadow-[2px_0_4px_-2px_rgba(0,0,0,0.05)] w-24 min-w-[6rem] bg-muted/40">
                              {group.time}
                            </TableCell>
                            {employees.map((emp) => (
                              <TableCell key={emp.employee_id} className="text-right font-medium">
                                {matrixChip(group.summedAmounts, emp.employee_id)}
                              </TableCell>
                            ))}
                          </TableRow>
                          {isExpanded && group.rows.map((row, idx) => {
                            const isProductRow = row.item_type === 'product'
                            return (
                              <TableRow
                                key={`${group.billNumber}-${idx}`}
                                className={`cursor-pointer hover:bg-primary/5 ${isProductRow ? 'bg-green-50/50' : ''}`}
                                onClick={() => row.bill_id && navigate(`/bills/${row.bill_id}?returnTo=${encodeURIComponent(buildReturnTo(location))}`)}
                              >
                                <TableCell className={`font-medium sticky left-0 z-[1] border-r shadow-[2px_0_4px_-2px_rgba(0,0,0,0.05)] w-[160px] min-w-[160px] pl-10 ${isProductRow ? 'bg-green-50/50' : 'bg-white'}`}>
                                  <div className="flex items-center gap-1.5">
                                    {isProductRow && <ShoppingBag className="h-3.5 w-3.5 text-green-600 shrink-0" />}
                                    <span>{row.service_name}</span>
                                  </div>
                                  {isProductRow && row.sale_amount != null && (
                                    <div className="text-xs text-green-600 mt-0.5">Sale: {formatCurrency(row.sale_amount)}</div>
                                  )}
                                </TableCell>
                                <TableCell className={`font-mono text-sm sticky left-[160px] z-[1] border-r shadow-[2px_0_4px_-2px_rgba(0,0,0,0.05)] w-24 min-w-[6rem] ${isProductRow ? 'bg-green-50/50' : 'bg-white'}`}>
                                  {row.time}
                                </TableCell>
                                {employees.map((emp) => (
                                  <TableCell key={emp.employee_id} className="text-right">
                                  {matrixChip(row.amounts, emp.employee_id)}
                                  </TableCell>
                                ))}
                              </TableRow>
                            )
                          })}
                        </React.Fragment>
                      )
                    })}
                  </TableBody>
                  <tfoot>
                    <tr className="border-t-2 font-bold">
                      <td className="p-2 sticky left-0 z-[1] border-r shadow-[2px_0_4px_-2px_rgba(0,0,0,0.05)] bg-white">
                        {singleDayMatrix.length} rows
                      </td>
                      <td className="sticky left-[160px] z-[1] border-r shadow-[2px_0_4px_-2px_rgba(0,0,0,0.05)] bg-white" />
                      {employees.map((emp) => (
                        <td key={emp.employee_id} className="p-2 text-right">
                          {canSeeFinancials
                            ? (matrixColumnTotals[emp.employee_id] != null
                              ? formatCurrency(matrixColumnTotals[emp.employee_id])
                              : '—')
                            : ''}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </Table>
                </div>
                <div className="flex flex-wrap items-center gap-4 border-t px-4 py-2 text-xs text-muted-foreground">
                  <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-blue-50 ring-1 ring-blue-200" />Single</span>
                  <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-amber-100 ring-1 ring-amber-200" />Split between staff</span>
                  <span>{employees.length} employees · scroll right for more</span>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t">
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-muted-foreground">
                      {matrixTotal === 0
                        ? 'No rows'
                        : `Showing ${(matrixPageSafe - 1) * matrixPageSize + 1}–${Math.min(matrixPageSafe * matrixPageSize, matrixTotal)} of ${matrixTotal}`}
                    </span>
                    <SelectField
                      className="h-8 rounded-md border border-input bg-background px-2 text-sm"
                      value={matrixPageSize}
                      onChange={(e) => setMatrixPageSize(Number(e.target.value))}
                    >
                      {[10, 25, 50, 100].map((n) => (
                        <option key={n} value={n}>{n} per page</option>
                      ))}
                    </SelectField>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 w-8 p-0"
                      disabled={matrixPageSafe <= 1}
                      onClick={() => setMatrixPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="min-w-[100px] text-center text-sm">
                      Page {matrixPageSafe} of {matrixTotalPages}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 w-8 p-0"
                      disabled={matrixPageSafe >= matrixTotalPages}
                      onClick={() => setMatrixPage((p) => Math.min(matrixTotalPages, p + 1))}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Employee Detail View */}
          {activeEmployee && (
            <>
              {/* Summary cards */}
              <div className={`grid grid-cols-2 gap-3 ${canSeeFinancials ? 'lg:grid-cols-4' : 'lg:grid-cols-2'}`}>
                <Kpi icon={Scissors} label="Services" value={activeEmployee.services_completed} hint={`${effectiveStart}${effectiveStart !== effectiveEnd ? ` to ${effectiveEnd}` : ''}`} />
                <Kpi
                  icon={Star}
                  iconTone="text-amber-500"
                  label="Stars"
                  action={!editingGoal ? (
                    <button type="button" onClick={() => handleStartGoalEdit(activeEmployee)} className="font-medium text-primary hover:underline">
                      Goal {activeEmployee.monthly_star_goal} · Edit
                    </button>
                  ) : (
                    <span className="flex items-center gap-1">
                      <Input type="number" min="0" value={goalValue} onChange={(e) => setGoalValue(e.target.value)} className="h-6 w-20 px-2 text-xs" />
                      <button type="button" onClick={handleSaveGoal} aria-label="Save goal" className="text-green-600 hover:text-green-700"><Check className="h-3.5 w-3.5" /></button>
                      <button type="button" onClick={() => setEditingGoal(false)} aria-label="Cancel" className="text-red-500 hover:text-red-600"><X className="h-3.5 w-3.5" /></button>
                    </span>
                  )}
                >
                  <div className="mt-0.5 flex items-baseline gap-2">
                    <span className="text-xl font-bold tabular-nums">{activeEmployee.star_points}</span>
                    <span className="text-xs font-semibold text-amber-700">
                      {activeEmployee.monthly_star_goal > 0 ? Math.round((activeEmployee.star_points / activeEmployee.monthly_star_goal) * 100) : 0}% of goal
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-amber-100">
                    <div className="h-full rounded-full bg-amber-500 transition-all" style={{ width: `${Math.min(100, activeEmployee.monthly_star_goal > 0 ? (activeEmployee.star_points / activeEmployee.monthly_star_goal) * 100 : 0)}%` }} />
                  </div>
                  <div className="mt-1 text-xs text-muted-foreground">{activeEmployee.daily_avg_stars} a day on average</div>
                </Kpi>
                {canSeeFinancials && showServiceEarningsCard && (
                  <Kpi icon={Wallet} label="Service earnings" value={formatCurrency(activeEmployee.revenue_generated - (activeEmployee.product_incentives || 0))} />
                )}
                {canSeeFinancials && (
                  <Kpi
                    icon={ShoppingBag}
                    iconTone="text-green-600"
                    label="Products"
                    value={formatCurrency(activeEmployee.product_sales || 0)}
                    hint={`${formatCurrency(activeEmployee.product_incentives || incentiveSummary.total_incentive || 0)} incentive · see incentives →`}
                    onClick={() => setDetailTab('incentives')}
                  />
                )}
              </div>

              {hasIncentives && (
                <div role="tablist" aria-label="Employee detail" className="inline-flex self-start rounded-lg border bg-muted/40 p-0.5">
                  {[['services', 'Services', '1'], ['incentives', 'Incentives', '2']].map(([k, label, key]) => (
                    <button key={k} type="button" role="tab" aria-selected={detailTab === k} onClick={() => setDetailTab(k)}
                      className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${detailTab === k ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>
                      {label}<Kbd>{key}</Kbd>
                    </button>
                  ))}
                </div>
              )}

              {/* Daily Breakdown: time-ordered when single day, else by date */}
              {(!hasIncentives || detailTab === 'services') && <Card className="flex min-h-0 flex-1 flex-col">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">
                    {isSingleDay ? 'Services by time' : 'Daily Breakdown'}
                  </CardTitle>
                  <CardDescription>
                    {activeEmployee.employee_name} &bull; {effectiveStart}{effectiveStart !== effectiveEnd ? ` to ${effectiveEnd}` : ''}
                  </CardDescription>
                  {!isSingleDay && (
                    <div role="group" aria-label="How services are shown" className="mt-2 inline-flex w-fit rounded-lg border bg-muted/40 p-0.5 text-xs">
                      {[['list', 'One by one'], ['chips', 'Compact']].map(([v, label]) => (
                        <button key={v} type="button" aria-pressed={dailyView === v} onClick={() => pickView(v)} className={`rounded-md px-2.5 py-1 font-medium transition-colors ${dailyView === v ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{label}</button>
                      ))}
                    </div>
                  )}
                </CardHeader>
                <CardContent className="min-h-0 flex-1 overflow-auto">
                  {isSingleDay && singleDayServicesByTime.length > 0 ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-[35%]">Item</TableHead>
                          <TableHead className="w-20">Time</TableHead>
                          <TableHead>Split</TableHead>
                          {canSeeFinancials && <TableHead className="text-right">Amount</TableHead>}
                          <TableHead className="text-right">Stars</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        <PagedBody items={singleDayServicesByTime}>{(s, i) => {
                          const isProduct = s.item_type === 'product'
                          return (
                          <TableRow
                            key={i}
                            className={`cursor-pointer hover:bg-primary/5 ${isProduct ? 'bg-green-50/50' : ''}`}
                            onClick={() => openBill(s.bill_id)}
                            title={[s.bill_number && `Bill: ${s.bill_number}`, s.book_number && `Book: ${s.book_number}`].filter(Boolean).join(' · ') || undefined}
                          >
                            <TableCell className="font-medium">
                              <div className="flex items-center gap-1.5">
                                {isProduct && <ShoppingBag className="h-3.5 w-3.5 text-green-600 shrink-0" />}
                                {s.service_name}
                              </div>
                            </TableCell>
                            <TableCell className="font-mono text-sm">{s.time || '—'}</TableCell>
                            <TableCell>
                              {s.contribution_type === 'full' ? (
                                <span className="text-muted-foreground text-sm">Full</span>
                              ) : (
                                <Badge variant="secondary" className="text-xs">
                                  {s.contribution_percent}%
                                </Badge>
                              )}
                            </TableCell>
                            {canSeeFinancials && (
                              <TableCell className="text-right">
                                {isProduct ? (
                                  <div>
                                    <div className="font-medium">{formatCurrency(s.sale_amount)}</div>
                                    <div className="text-xs text-green-600">→ {formatCurrency(s.earnings)} incentive</div>
                                  </div>
                                ) : (
                                  <span className="font-medium">{formatCurrency(s.earnings)}</span>
                                )}
                              </TableCell>
                            )}
                            <TableCell className="text-right">
                              <span className="flex items-center justify-end gap-1">
                                <Star className="h-3.5 w-3.5 text-yellow-500 fill-yellow-500" />
                                {s.stars}
                              </span>
                            </TableCell>
                          </TableRow>
                          )
                        }}</PagedBody>
                        <TableRow className="font-bold border-t-2 bg-muted/50">
                          <TableCell>Total</TableCell>
                          <TableCell></TableCell>
                          <TableCell></TableCell>
                          {canSeeFinancials && (
                            <TableCell className="text-right">
                              {formatCurrency(activeEmployee.revenue_generated - (activeEmployee.product_incentives || 0))}
                            </TableCell>
                          )}
                          <TableCell className="text-right">
                            <span className="flex items-center justify-end gap-1">
                              <Star className="h-3.5 w-3.5 text-yellow-500 fill-yellow-500" />
                              {activeEmployee.star_points}
                            </span>
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  ) : activeEmployee.daily_breakdown && activeEmployee.daily_breakdown.length > 0 ? (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Date</TableHead>
                          <TableHead>Services</TableHead>
                          <TableHead>Contribution</TableHead>
                          <TableHead>Stars</TableHead>
                          {canSeeFinancials && <TableHead className="text-right">Earnings</TableHead>}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {activeEmployee.daily_breakdown.map((day) => (
                          <TableRow key={day.date}>
                            <TableCell className="font-medium whitespace-nowrap">
                              {new Date(day.date + 'T00:00:00').toLocaleDateString('en-IN', {
                                timeZone: 'Asia/Kolkata',
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric',
                              })}
                            </TableCell>
                            <TableCell>{day.services_count}</TableCell>
                            <TableCell>
                              {dailyView === 'list' ? (
                                <ul className="space-y-1">
                                  {(day.services || []).map((s, i) => {
                                    const isProduct = s.item_type === 'product'
                                    return (
                                      <li key={i}>
                                        <button
                                          type="button"
                                          onClick={(e) => { e.stopPropagation(); openBill(s.bill_id) }}
                                          title={[s.bill_number && `Bill: ${s.bill_number}`, s.book_number && `Book: ${s.book_number}`].filter(Boolean).join(' · ') || undefined}
                                          className="flex w-full items-baseline gap-3 rounded px-1.5 py-0.5 text-left text-sm hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                        >
                                          <span className="w-12 shrink-0 font-mono text-xs text-muted-foreground">{s.time || ''}</span>
                                          <span className={`min-w-0 flex-1 ${isProduct ? 'text-green-700' : ''}`}>{s.service_name}</span>
                                          <span className="shrink-0 text-xs text-muted-foreground">
                                            {isProduct ? `${formatCurrency(s.sale_amount)} → ${formatCurrency(s.earnings)}` : s.contribution_type === 'full' ? 'Full' : `${s.contribution_percent}%`}
                                          </span>
                                        </button>
                                      </li>
                                    )
                                  })}
                                </ul>
                              ) : (
                              <div className="flex flex-wrap gap-1">
                                {(day.services || []).map((s, i) => {
                                  const isProduct = s.item_type === 'product'
                                  return (
                                  <Badge
                                    key={i}
                                    variant="outline"
                                    className={`cursor-pointer text-xs font-medium hover:ring-2 hover:ring-primary/30 ${isProduct ? 'border-green-200 bg-green-50 text-green-700' : s.contribution_type === 'full' ? 'border-primary/15 bg-primary/5 text-primary' : 'border-slate-200 bg-slate-50 text-slate-600'}`}
                                    title={[s.bill_number && `Bill: ${s.bill_number}`, s.book_number && `Book: ${s.book_number}`].filter(Boolean).join(' · ') || undefined}
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      openBill(s.bill_id)
                                    }}
                                  >
                                    {isProduct
                                      ? `${s.service_name}: ${formatCurrency(s.sale_amount)} → ${formatCurrency(s.earnings)} (${s.contribution_percent || ''}%)`
                                      : `${s.time ? `${s.time} ` : ''}${s.service_name}: ${s.contribution_type === 'full' ? 'Full' : `${s.contribution_percent}%`}`
                                    }
                                  </Badge>
                                  )
                                })}
                              </div>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-1">
                                <Star className="h-3 w-3 text-yellow-500 fill-yellow-500" />
                                {day.stars}
                              </div>
                            </TableCell>
                            {canSeeFinancials && (
                              <TableCell className="text-right font-semibold">
                                {formatCurrency(day.earnings)}
                              </TableCell>
                            )}
                          </TableRow>
                        ))}
                        <TableRow className="font-bold border-t-2 bg-muted/50">
                          <TableCell>Total</TableCell>
                          <TableCell>{activeEmployee.services_completed}</TableCell>
                          <TableCell></TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Star className="h-3 w-3 text-yellow-500 fill-yellow-500" />
                              {activeEmployee.star_points}
                            </div>
                          </TableCell>
                          {canSeeFinancials && (
                            <TableCell className="text-right">
                              {formatCurrency(activeEmployee.revenue_generated - (activeEmployee.product_incentives || 0))}
                            </TableCell>
                          )}
                        </TableRow>
                      </TableBody>
                    </Table>
                  ) : (
                    <p className="text-muted-foreground text-center py-6 text-sm">
                      No data for this employee in the selected period
                    </p>
                  )}
                </CardContent>
              </Card>}
            </>
          )}

          {/* Overview (when no specific employee is selected) */}
          {!activeEmployee && employees.length > 0 && (
            <>

              {overviewTab === 'performance' && (<Card className="flex min-h-0 flex-1 flex-col">
                <CardContent className="flex min-h-0 flex-1 flex-col p-0">
                  <div ref={fit.bodyRef} className="min-h-0 flex-1 overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Services</TableHead>
                        <TableHead>Stars</TableHead>
                        {canSeeFinancials && showServiceEarningsCard && (
                          <TableHead className="text-right">Service Earnings</TableHead>
                        )}
                        {canSeeFinancials && (
                          <>
                            <TableHead className="text-right">Product Sales</TableHead>
                            <TableHead className="text-right">Product Incentives</TableHead>
                            <TableHead className="text-right">Staff Incentive</TableHead>
                          </>
                        )}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {perfPaged.pageItems.map((e) => (
                        <TableRow
                          key={e.employee_id}
                          className="cursor-pointer hover:bg-muted/50"
                          onClick={() => setActiveEmployeeId(e.employee_id)}
                        >
                          <TableCell className="font-medium">
                            <div className="flex items-center gap-1.5">
                              {e.branches?.map((b) => (
                                <BranchColorDot key={b.id} color={b.color_code} />
                              )) || <BranchColorDot color={e.branch?.color_code} />}
                              {e.employee_name}
                            </div>
                          </TableCell>
                          <TableCell>{e.services_completed}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Star className="h-3.5 w-3.5 text-yellow-500 fill-yellow-500" />
                              <span>{e.star_points}</span>
                              <span className="text-xs text-muted-foreground">/ {e.monthly_star_goal}</span>
                            </div>
                          </TableCell>
                          {canSeeFinancials && showServiceEarningsCard && (
                            <TableCell className="text-right font-bold">
                              <div className="flex items-center justify-end gap-3">
                                {formatCurrency(e.revenue_generated - (e.product_incentives || 0))}
                                <div className="hidden h-1.5 w-28 overflow-hidden rounded-full bg-muted lg:block" aria-hidden="true">
                                  <div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(2, Math.round(((e.revenue_generated - (e.product_incentives || 0)) / topEarning) * 100))}%` }} />
                                </div>
                              </div>
                            </TableCell>
                          )}
                          {canSeeFinancials && (
                            <>
                              <TableCell className="text-right">
                                {e.product_sales ? formatCurrency(e.product_sales) : <span className="text-muted-foreground/60">—</span>}
                              </TableCell>
                              <TableCell className="text-right font-medium text-green-600">
                                {e.product_incentives ? formatCurrency(e.product_incentives) : <span className="text-muted-foreground/60">—</span>}
                              </TableCell>
                              <TableCell className="text-right font-medium text-primary">
                                {staffIncentiveByEmployee.has(e.employee_id)
                                  ? formatCurrency(staffIncentiveByEmployee.get(e.employee_id).total_incentive)
                                  : <span className="text-muted-foreground/60">—</span>}
                              </TableCell>
                            </>
                          )}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  </div>
                  <div className="flex items-center justify-between border-t px-3 py-2 text-xs text-muted-foreground"><span>{employees.length} employees</span><Pager {...perfPaged} /></div>
                </CardContent>
              </Card>)}

            </>
          )}

          {employees.length === 0 && !isLoading && (
            <Card>
              <CardContent className="py-16">
                <p className="text-muted-foreground text-center">
                  No completed service data for the selected time range.
                </p>
                <p className="text-muted-foreground text-center text-sm mt-2">
                  Try a wider date range or another branch. Staff incentive totals for the month are shown below.
                </p>
              </CardContent>
            </Card>
          )}

          {/* Incentives of the selected employee: staff incentive on the left, product incentives on the right. */}
          {canSeeFinancials && activeEmployee && detailTab === 'incentives' && (() => {
            const r = isOwner && staffIncentivePeriod ? staffIncentiveByEmployee.get(activeEmployeeId) : null
            const records = incentiveByEmployee[0]?.records || []
            const billCount = new Set(records.map((x) => x.bill_number)).size
            const selectCls = 'h-9 rounded-md border bg-background px-2 text-sm'
            const line = (label, v) => (
              <div className="flex items-center justify-between px-3 py-2 text-sm">
                <span className={v ? '' : 'text-muted-foreground'}>{label}</span>
                <span className={`tabular-nums ${v ? 'font-medium' : 'text-muted-foreground'}`}>{formatCurrency(v)}</span>
              </div>
            )
            const stat = (label, value, tone = '') => (
              <div className="rounded-lg border bg-muted/30 px-3 py-2">
                <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
                <div className={`mt-0.5 text-lg font-semibold tabular-nums ${tone}`}>{value}</div>
              </div>
            )
            return (
              <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-2">
                {isOwner && staffIncentivePeriod && (
                  <Card className="flex min-h-0 min-w-0 flex-col overflow-hidden" aria-label="Staff incentive">
                    <div className="border-b px-4 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="flex items-center gap-2 text-base font-semibold"><Target className="h-4 w-4 text-primary" />Staff incentive</h2>
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">Owner only</span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">{rangeLabel(effectiveStart, effectiveEnd)} · follows the dates above</p>
                      <div className="mt-2 text-2xl font-bold tabular-nums text-primary">{formatCurrency(Number(r?.total_incentive || 0))}</div>
                      <div className="text-xs text-muted-foreground">Total payout</div>
                    </div>
                    <div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
                      {!r ? (
                        <div className="rounded-lg border border-dashed py-8 text-center text-sm text-muted-foreground">No staff incentive for this period.</div>
                      ) : (
                        <>
                          <div className="grid grid-cols-2 gap-2">
                            {stat('Earnings', formatCurrency(Number(r.service_revenue || 0)))}
                            {stat('Stars', `${Math.round(Number(r.total_stars || 0))} ★`, 'text-amber-700')}
                          </div>
                          <div className="divide-y overflow-hidden rounded-lg border">
                            {line('Target bonus', Number(r.target_incentive || 0))}
                            {line('Star bonus', Number(r.monthly_star_incentive || 0))}
                            {line('Daily bonus', Number(r.daily_incentive || 0) + Number(r.daily_star_incentive || 0))}
                            {line('Punctuality', Number(r.punctuality_amount || 0))}
                            {Number(r.female_incentive || 0) > 0 && line('Female add-ons', Number(r.female_incentive))}
                            <div className="flex items-center justify-between bg-primary/5 px-3 py-2.5 font-semibold"><span>Total payout</span><span className="tabular-nums text-primary">{formatCurrency(Number(r.total_incentive || 0))}</span></div>
                          </div>
                        </>
                      )}
                      <button type="button" className="text-sm text-primary hover:underline" onClick={() => { update({ focus: '', all: '1' }); setOverviewTab('staff') }}>
                        See all employees' payouts →
                      </button>
                    </div>
                  </Card>
                )}

                <Card className={`flex min-h-0 min-w-0 flex-col overflow-hidden ${isOwner && staffIncentivePeriod ? '' : 'md:col-span-2'}`} aria-label="Product incentives">
                  <div className="border-b px-4 py-3">
                    <h2 className="flex items-center gap-2 text-base font-semibold"><ShoppingBag className="h-4 w-4 text-green-700" />Product incentives</h2>
                    <p className="mt-0.5 text-xs text-muted-foreground">Incentive on each product sold in the selected dates</p>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {stat('Bills', billCount)}
                      {stat('Products sold', formatCurrency(incentiveSummary.total_sales || 0))}
                      {stat('Total incentive', formatCurrency(incentiveSummary.total_incentive || 0), 'text-green-700')}
                    </div>
                  </div>
                  <div className="min-h-0 flex-1 overflow-auto">
                    {incentiveLoading ? (
                      <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
                    ) : records.length === 0 ? (
                      <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
                        <ShoppingBag className="h-8 w-8 text-muted-foreground/40" />
                        <p className="font-medium">No product incentives in this period</p>
                        <p className="max-w-sm text-sm text-muted-foreground">Incentives are recorded when this person sells a product that has a product incentive % set in Settings.</p>
                      </div>
                    ) : (
                      <table className="w-full text-sm">
                        <thead className="sticky top-0 z-10 bg-muted/90 backdrop-blur">
                          <tr className="h-9 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                            <th className="px-3">Product</th><th className="px-3">Bill</th>
                            <th className="px-3 text-right">Sale</th><th className="px-3 text-right">%</th><th className="px-3 text-right">Incentive</th>
                          </tr>
                        </thead>
                        <tbody>
                          {records.map((x) => (
                            <tr key={x.incentive_id} className="h-11 border-t hover:bg-muted/40">
                              <td className="max-w-[220px] truncate px-3 font-medium" title={x.product_name}>{x.product_name}</td>
                              <td className="whitespace-nowrap px-3 leading-tight">
                                <span className="block text-xs">{x.bill_date ? new Date(x.bill_date).toLocaleDateString('en-IN', { timeZone: 'UTC', day: '2-digit', month: 'short' }) : '—'}</span>
                                <span className="block font-mono text-[10px] text-muted-foreground">{x.bill_number}</span>
                              </td>
                              <td className="px-3 text-right tabular-nums">{formatCurrency(x.sale_amount)}</td>
                              <td className="px-3 text-right tabular-nums text-muted-foreground">{x.percentage}%</td>
                              <td className="px-3 text-right font-medium tabular-nums text-green-700">{formatCurrency(x.incentive_amount)}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="sticky bottom-0 bg-muted/90 font-semibold backdrop-blur">
                          <tr className="h-10 border-t-2">
                            <td className="px-3" colSpan={2}>Total</td>
                            <td className="px-3 text-right tabular-nums">{formatCurrency(incentiveSummary.total_sales || 0)}</td>
                            <td />
                            <td className="px-3 text-right tabular-nums text-green-700">{formatCurrency(incentiveSummary.total_incentive || 0)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    )}
                  </div>
                </Card>
              </div>
            )
          })()}

          {canSeeFinancials && !activeEmployee && overviewTab === 'product' && <Card id="product-incentives">

            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <ShoppingBag className="h-4 w-4 text-green-700" />
                Product incentives
              </CardTitle>
              <CardDescription>
                Product sale incentive earnings for the selected period
              </CardDescription>
            </CardHeader>
            <CardContent>
              {incentiveLoading ? (
                <div className="flex justify-center py-8">
                  <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : incentiveByEmployee.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                  <ShoppingBag className="h-8 w-8 text-muted-foreground/40" />
                  <p className="font-medium">No product incentives in this period</p>
                  <p className="max-w-md text-sm text-muted-foreground">Incentives are recorded when staff sell a product that has a product incentive % set in Settings → Incentives → Product sale rules.</p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-muted/50 rounded-lg p-3 text-center">
                      <p className="text-xs text-muted-foreground">Total Incentive</p>
                      <p className="text-lg font-bold text-green-600">{formatCurrency(incentiveSummary.total_incentive || 0)}</p>
                    </div>
                    <div className="bg-muted/50 rounded-lg p-3 text-center">
                      <p className="text-xs text-muted-foreground">Records</p>
                      <p className="text-lg font-bold">{incentiveSummary.record_count || 0}</p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {incentiveByEmployee.map((emp) => (
                      <div key={emp.employee_id} className="border rounded-lg">
                        <button
                          className="w-full flex items-center justify-between px-4 py-3 hover:bg-muted/50 transition-colors"
                          onClick={() => setExpandedIncentiveEmp(expandedIncentiveEmp === emp.employee_id ? null : emp.employee_id)}
                        >
                          <div className="flex items-center gap-2">
                            <ChevronDown className={`h-4 w-4 transition-transform ${expandedIncentiveEmp === emp.employee_id ? '' : '-rotate-90'}`} />
                            <span className="font-medium">{emp.employee_name}</span>
                          </div>
                          <div className="flex gap-4 text-sm">
                            <span>Sales: <span className="font-semibold">{formatCurrency(emp.total_sales)}</span></span>
                            <span>Incentive: <span className="font-semibold text-green-600">{formatCurrency(emp.total_incentive)}</span></span>
                          </div>
                        </button>
                        {expandedIncentiveEmp === emp.employee_id && (
                          <div className="border-t">
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead>Bill #</TableHead>
                                  <TableHead>Date</TableHead>
                                  <TableHead>Product</TableHead>
                                  <TableHead className="text-right">Sale</TableHead>
                                  <TableHead className="text-right">%</TableHead>
                                  <TableHead className="text-right">Incentive</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                <PagedBody items={emp.records || []}>{(r) => (
                                  <TableRow key={r.incentive_id}>
                                    <TableCell className="text-sm">{r.bill_number}</TableCell>
                                    <TableCell className="text-sm">
                                      {r.bill_date ? new Date(r.bill_date).toLocaleDateString('en-IN', { timeZone: 'UTC', day: '2-digit', month: 'short' }) : '—'}
                                    </TableCell>
                                    <TableCell>{r.product_name}</TableCell>
                                    <TableCell className="text-right">{formatCurrency(r.sale_amount)}</TableCell>
                                    <TableCell className="text-right">{r.percentage}%</TableCell>
                                    <TableCell className="text-right font-medium text-green-600">{formatCurrency(r.incentive_amount)}</TableCell>
                                  </TableRow>
                                )}</PagedBody>
                              </TableBody>
                            </Table>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>}

          {isOwner && staffIncentivePeriod && !activeEmployee && overviewTab === 'staff' && (
            <StaffIncentivesSection
              id="staff-incentives"
              embedded
              year={staffIncentivePeriod.year}
              month={staffIncentivePeriod.month}
              branchId={effectiveBranch}
              employeeId={activeEmployeeId || selectedEmployee || ''}
              showOwnerActions={isOwner}
              startDate={effectiveStart}
              endDate={effectiveEnd}
              multiMonthNote="Incentives of the selected dates only: earnings, stars, daily and punctuality incentives of those days. Target and monthly-star bonuses belong to the whole month, so they are counted only when the dates cover the full month."

            />
          )}
        </div>
      )}
    </div>
  )
}

export default StaffPerformancePage

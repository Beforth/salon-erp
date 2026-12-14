import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useSelector } from 'react-redux'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import * as Tooltip from '@radix-ui/react-tooltip'
import { toast } from 'sonner'
import { Clock, Calendar, Plus, Pencil, Power, PowerOff } from 'lucide-react'
import { shiftService } from '@/services/shift.service'
import { branchService } from '@/services/branch.service'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Kbd } from '@/components/ui/kbd'
import { DataList } from '@/components/ui/data-list'
import { usePaged } from '@/components/ui/pager'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { useFitRows } from '@/hooks/useFitRows'
import { useUrlState } from '@/hooks/useUrlState'
import { useSessionState } from '@/hooks/useSessionState'
import { useCan } from '@/lib/permissions'
import { formatCurrency } from '@/lib/utils'
import RosterGrid from '@/components/shifts/RosterGrid'

// ── Shift details shown when hovering a shift ───────────────────────────────
const hrs = (h) => `${h} h`
const GENDER = { male: ' (men only)', female: ' (women only)' }

function lateTierText(t) {
  const what = [
    t.deduct_amount != null && `fine ${formatCurrency(t.deduct_amount)}`,
    t.deduct_hours != null && `cut ${hrs(t.deduct_hours)} of pay`,
    t.extend_hours != null && `+${hrs(t.extend_hours)} to the shift`,
    t.flag_queue && 'last in queue',
  ].filter(Boolean).join(', ')
  return `Late over ${t.after_min} min: ${what}`
}

function completionTierText(t) {
  const what = [
    t.deduct_amount != null && `fine ${formatCurrency(t.deduct_amount)}`,
    t.deduct_hours != null && `cut ${hrs(t.deduct_hours)} of pay`,
    t.extend_hours != null && `add ${hrs(t.extend_hours)} penalty`,
  ].filter(Boolean).join(', ')
  return `Short by over ${t.after_min} min: ${what}`
}

function punctualityText(r) {
  const when = r.kind === 'early_arrival'
    ? (r.mode === 'relative' ? `Arrive ${r.minutes} min before shift` : `Arrive by ${r.time}`)
    : (r.mode === 'relative' ? `Leave ${r.minutes} min after shift end` : `Leave at/after ${r.time}`)
  return `${when}: ${formatCurrency(r.amount)}${GENDER[r.gender] || ''}`
}

function DetailBlock({ title, lines, empty }) {
  return (
    <div>
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{title}</p>
      {lines.length
        ? <ul className="mt-0.5 space-y-0.5">{lines.map((l) => <li key={l}>{l}</li>)}</ul>
        : <p className="mt-0.5 text-gray-400">{empty}</p>}
    </div>
  )
}

// The time late starts counting: shift start + grace.
function lateFrom(shift) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(shift.start_time || '')
  if (!m) return null
  const t = (Number(m[1]) * 60 + Number(m[2]) + Number(shift.grace_period || 0)) % 1440
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}

// One block per rule type: used on its own when hovering that column, and all together when hovering the shift.
const SECTIONS = {
  grace: (sh) => ({
    title: 'Grace period',
    lines: [`${sh.grace_period ?? 0} min after the shift starts (${sh.start_time})`, lateFrom(sh) && `Late counts from ${lateFrom(sh)}`].filter(Boolean),
  }),
  late: (sh) => ({ title: 'Late rules', lines: (sh.late_tiers || []).map(lateTierText), empty: 'No late fine' }),
  halfDay: (sh) => ({
    title: 'Half day',
    lines: [
      sh.half_day_late_after_min != null && `Late by more than ${sh.half_day_late_after_min} min`,
      sh.half_day_min_hours != null && `Worked less than ${hrs(sh.half_day_min_hours)}`,
    ].filter(Boolean),
    empty: 'No half-day rule',
  }),
  completion: (sh) => ({ title: 'Shift completion rules', lines: (sh.completion_tiers || []).map(completionTierText), empty: 'No completion rule' }),
  overtime: (sh) => ({
    title: 'Overtime',
    lines: [sh.overtime_allowed
      ? `Allowed${sh.overtime_extra_percent != null ? `, +${sh.overtime_extra_percent}% on the hourly rate` : ', payroll default extra %'}`
      : 'Not allowed: time past the shift end is not counted'],
  }),
  punctuality: (sh) => ({ title: 'Punctuality rewards', lines: (sh.punctuality_rules || []).map(punctualityText), empty: 'No punctuality reward' }),
}

function ShiftDetails({ shift }) {
  return (
    <div className="w-80 space-y-2 text-xs text-gray-800">
      <div className="flex items-center gap-2 border-b pb-2">
        <span className="h-3 w-3 shrink-0 rounded-sm border" style={{ backgroundColor: shift.color_code || 'transparent' }} />
        <span className="font-semibold">{shift.name}</span>
        <span className="ml-auto font-mono text-gray-500">{shift.start_time} – {shift.end_time}</span>
      </div>
      {Object.entries(SECTIONS).map(([key, make]) => <DetailBlock key={key} {...make(shift)} />)}
    </div>
  )
}

/** Shows `content` in a small card while the pointer is over `children`. */
function Hover({ content, side = 'bottom', children }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side={side} align="start" sideOffset={8} collisionPadding={8} className="z-50 max-w-sm rounded-lg border bg-white p-3 text-xs text-gray-800 shadow-lg">
          {content}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

/** A table cell that shows that one rule type's details when hovered. */
function RuleCell({ shift, section, children }) {
  return (
    <Hover content={<div className="w-64"><DetailBlock {...SECTIONS[section](shift)} /></div>}>
      <span className="cursor-help underline decoration-dotted decoration-gray-300 underline-offset-4">{children}</span>
    </Hover>
  )
}

const none = <span className="text-muted-foreground">—</span>
const STATUS = [['all', 'All'], ['active', 'Active'], ['inactive', 'Inactive']]

function ShiftPage() {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const fit = useFitRows()
  const [tabParam, setActiveTab] = useUrlState('tab', 'shifts')
  const activeTab = tabParam === 'schedule' ? 'schedule' : 'shifts'
  const [search, setSearch] = useSessionState('shifts.search', '')
  const [status, setStatus] = useSessionState('shifts.status', 'all')

  const { user } = useSelector((state) => state.auth)
  const isOwnerDev = ['owner', 'developer'].includes(user?.role)
  const can = useCan()
  const canManage = can('shifts.manage')
  const userBranchId = user?.branchId || user?.branch_id || user?.branch?.branch_id || user?.branch?.id || ''
  const [selectedBranchId, setSelectedBranchId] = useUrlState('branch', userBranchId)

  const { data: branchesData } = useQuery({
    queryKey: ['branches'],
    queryFn: () => branchService.getBranches({ is_active: 'true' }),
    enabled: activeTab === 'schedule' && isOwnerDev,
  })
  const branches = branchesData?.data || []

  const { data: shiftsData, isLoading, isFetching, error } = useQuery({
    queryKey: ['shifts'],
    queryFn: () => shiftService.getShifts(),
  })
  const shifts = useMemo(() => shiftsData?.data || [], [shiftsData])

  // Search by name or time; filter by active / inactive.
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return shifts.filter((sh) => (status === 'all' || (status === 'active') === Boolean(sh.is_active))
      && (!q || `${sh.name} ${sh.start_time} ${sh.end_time}`.toLowerCase().includes(q)))
  }, [shifts, search, status])
  const paged = usePaged(visible, fit.pageSize ?? 20)

  const toggleMutation = useMutation({
    mutationFn: (id) => shiftService.toggleActive(id),
    onSuccess: () => {
      toast.success('Shift updated')
      queryClient.invalidateQueries({ queryKey: ['shifts'] })
    },
    onError: (err) => toast.error(err.response?.data?.error?.message || 'Failed to change the shift'),
  })

  const openAdd = () => navigate('/shifts/new')
  const openEdit = (shift) => navigate(`/shifts/${shift.id}/edit`)
  const toggle = (shift) => { if (!toggleMutation.isPending) toggleMutation.mutate(shift.id) }
  const switchTab = () => setActiveTab(activeTab === 'shifts' ? 'schedule' : 'shifts')

  const tabs = (
    <div className="inline-flex rounded-lg border bg-muted/40 p-0.5" role="tablist" aria-label="View">
      {[['shifts', 'Shifts', Clock], ['schedule', 'Employee schedule', Calendar]].map(([key, label, Icon]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={activeTab === key}
          onClick={() => setActiveTab(key)}
          className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${activeTab === key ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
        >
          <Icon className="h-4 w-4" />{label}
        </button>
      ))}
    </div>
  )

  if (activeTab === 'schedule') {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Shifts</h1>
          <p className="text-sm text-gray-500">Who works which shift, day by day.</p>
        </div>
        {tabs}
        {isOwnerDev && (
          <div className="max-w-xs">
            <Label className="mb-1 block text-xs">Branch</Label>
            <SearchableSelect
              options={branches.map((b) => ({ value: b.branch_id, label: b.name }))}
              value={selectedBranchId}
              onChange={setSelectedBranchId}
              placeholder="All branches"
            />
          </div>
        )}
        <RosterGrid branchId={isOwnerDev ? selectedBranchId : userBranchId} />
      </div>
    )
  }

  const count = (list, word) => ((list || []).length ? `${list.length} ${word}${list.length > 1 ? 's' : ''}` : none)

  // All / Active / Inactive, beside the Add button so the search bar stands on its own.
  const statusFilter = (
          <div className="inline-flex rounded-lg border bg-muted/40 p-0.5" role="group" aria-label="Status">
            {STATUS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={status === key}
                onClick={() => setStatus(key)}
                className={`rounded-md px-3 py-1 text-sm font-medium transition-colors ${status === key ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
              >
                {label}
              </button>
            ))}
          </div>
  )

  return (
    <Tooltip.Provider delayDuration={250}>
      <DataList
        fit={fit}
        title="Shifts"
        subtitle="Shift timings and their rules. Hover a shift or a rule to see the details."
        headerActions={(
          <>
            {statusFilter}
            {canManage && (
              <Button size="sm" onClick={openAdd}>
                <Plus className="mr-1.5 h-4 w-4" />Add shift<Kbd className="ml-2 border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">a</Kbd>
              </Button>
            )}
          </>
        )}
        tabs={tabs}
        search={{ value: search, onChange: setSearch, placeholder: 'Search shift name or time...' }}
        columns={[
          {
            header: 'Shift',
            cell: (sh) => (
              <Hover side="right" content={<ShiftDetails shift={sh} />}>
                  <div className="flex items-center gap-2.5">
                    <span className="h-4 w-4 shrink-0 rounded border" style={{ backgroundColor: sh.color_code || 'transparent' }} aria-hidden="true" />
                    <div className="min-w-0 leading-tight">
                      <p className={`truncate font-medium ${sh.is_active ? '' : 'text-muted-foreground'}`}>{sh.name}</p>
                      <p className="font-mono text-[11px] text-muted-foreground">{sh.start_time} – {sh.end_time}</p>
                    </div>
                  </div>
              </Hover>
            ),
          },
          { header: 'Grace', className: 'tabular-nums', cell: (sh) => <RuleCell shift={sh} section="grace">{sh.grace_period ?? 0} min</RuleCell> },
          { header: 'Late rules', cell: (sh) => <RuleCell shift={sh} section="late">{count(sh.late_tiers, 'tier')}</RuleCell> },
          {
            header: 'Half day',
            cell: (sh) => (
              <RuleCell shift={sh} section="halfDay">
                {[
                  sh.half_day_late_after_min != null && `Late > ${sh.half_day_late_after_min} min`,
                  sh.half_day_min_hours != null && `< ${sh.half_day_min_hours} h`,
                ].filter(Boolean).join(' or ') || none}
              </RuleCell>
            ),
          },
          { header: 'Completion', cell: (sh) => <RuleCell shift={sh} section="completion">{count(sh.completion_tiers, 'rule')}</RuleCell> },
          {
            header: 'Overtime',
            cell: (sh) => (
              <RuleCell shift={sh} section="overtime">
                {sh.overtime_allowed
                  ? <span className="text-emerald-700">Allowed{sh.overtime_extra_percent != null ? ` +${sh.overtime_extra_percent}%` : ''}</span>
                  : <span className="font-medium text-red-600">Not allowed</span>}
              </RuleCell>
            ),
          },
          { header: 'Punctuality', cell: (sh) => <RuleCell shift={sh} section="punctuality">{count(sh.punctuality_rules, 'reward')}</RuleCell> },
          ...(canManage ? [{
            header: '', className: 'w-[90px]', actions: true, wrap: true,
            cell: (sh) => (
              <div className="flex justify-end gap-1">
                <Button size="sm" variant="ghost" aria-label={`Edit ${sh.name}`} onClick={() => openEdit(sh)}><Pencil className="h-3.5 w-3.5" /></Button>
                <Button
                  size="sm"
                  variant="ghost"
                  title={sh.is_active ? 'Active: click to make inactive' : 'Inactive: click to make active'}
                  aria-label={sh.is_active ? `Make ${sh.name} inactive` : `Make ${sh.name} active`}
                  disabled={toggleMutation.isPending}
                  onClick={() => toggle(sh)}
                >
                  {sh.is_active ? <Power className="h-3.5 w-3.5 text-green-600" /> : <PowerOff className="h-3.5 w-3.5 text-red-600" />}
                </Button>
              </div>
            ),
          }] : []),
        ]}
        rows={paged.pageItems}
        rowKey={(sh) => sh.id}
        isLoading={isLoading}
        isFetching={isFetching}
        error={error}
        errorText="Could not load shifts. Try again."
        emptyTitle="No shifts yet"
        emptyHint={canManage ? 'Press a to add the first shift.' : undefined}
        filtered={Boolean(search) || status !== 'all'}
        onClearFilters={() => { setSearch(''); setStatus('all') }}
        paging={{ page: paged.page, totalPages: paged.totalPages, total: paged.total, setPage: paged.setPage }}
        onOpen={canManage ? openEdit : undefined}
        actions={canManage ? { e: { run: openEdit, label: 'edit' }, o: { run: toggle, label: 'active / inactive' } } : {}}
        global={{ ...(canManage ? { a: { run: openAdd, label: 'add shift' } } : {}), t: { run: switchTab, label: 'employee schedule' } }}
        noun="shifts"
      />
    </Tooltip.Provider>
  )
}

export default ShiftPage

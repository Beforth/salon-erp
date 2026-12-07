import { useState, useEffect, useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSelector } from 'react-redux'
import { toast } from 'sonner'
import { Plus, Trash2, Loader2, RotateCcw, Save } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { branchService } from '@/services/branch.service'
import { incentiveConfigService } from '@/services/incentiveConfig.service'
import { confirmAction } from '@/lib/dialogs'

const num = (v) => (v === '' || v === null || v === undefined ? '' : Number(v))

function Section({ title, action, children }) {
  return (
    <section className="overflow-hidden rounded-lg border">
      <div className="flex h-11 items-center justify-between gap-3 border-b bg-gray-50 px-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  )
}

function Row({ label, hint, children }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b px-4 py-2.5 last:border-b-0">
      <div>
        <p className="text-sm font-medium text-gray-900">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="w-32 shrink-0">{children}</div>
    </div>
  )
}

const TIER_GRID = 'grid grid-cols-[1fr_1fr_2.25rem] items-center gap-3 px-4'

function Tiers({ title, starsLabel, rateLabel, tiers, onAdd, onChange, onRemove }) {
  return (
    <Section
      title={title}
      action={<Button size="sm" variant="outline" className="h-8 bg-white text-xs" onClick={onAdd}><Plus className="mr-1 h-3 w-3" />Add tier</Button>}
    >
      <div className={`${TIER_GRID} border-b py-2 text-xs text-muted-foreground`}><span>{starsLabel}</span><span>{rateLabel}</span><span /></div>
      {tiers.length === 0 && <p className="px-4 py-3 text-sm text-muted-foreground">No tiers yet.</p>}
      {tiers.map((t, i) => (
        <div key={i} className={`${TIER_GRID} border-b py-2 last:border-b-0`}>
          <Input className="h-9" type="number" value={t.minStars ?? t.minServices} onChange={(e) => onChange(i, 'minStars', e.target.value)} />
          <Input className="h-9" type="number" step="0.01" value={t.rate} onChange={(e) => onChange(i, 'rate', e.target.value)} />
          <Button size="sm" variant="ghost" className="h-9 px-0" aria-label="Remove tier" onClick={() => onRemove(i)}><Trash2 className="h-4 w-4 text-red-600" /></Button>
        </div>
      ))}
    </Section>
  )
}

export default function StaffIncentiveConfig() {
  const { user } = useSelector((state) => state.auth)
  const queryClient = useQueryClient()
  const isOwner = user?.role === 'owner' || user?.role === 'developer'

  const [selectedBranchId, setSelectedBranchId] = useState('')
  const [draft, setDraft] = useState(null)

  const { data: branchesResp } = useQuery({
    queryKey: ['branches', { active: true }],
    queryFn: () => branchService.getBranches({ active: true }),
  })
  const branches = useMemo(
    () => branchesResp?.data?.filter((b) => b.is_salon !== false) || [],
    [branchesResp]
  )

  useEffect(() => {
    if (!selectedBranchId && branches.length > 0) {
      setSelectedBranchId(branches[0].branch_id || branches[0].id)
    }
  }, [branches, selectedBranchId])

  const { data: configResp, isLoading, isError } = useQuery({
    queryKey: ['incentive-config', selectedBranchId],
    queryFn: () => incentiveConfigService.getForBranch(selectedBranchId),
    enabled: !!selectedBranchId,
  })

  useEffect(() => {
    if (configResp?.data) {
      const c = configResp.data
      setDraft({
        p1RevenueMultiplier: c.p1_revenue_multiplier,
        p1PayoutRate: c.p1_payout_rate,
        p2Tiers: [...(c.p2_tiers || [])],
        p3DailyThresholdRatio: c.p3_daily_threshold_ratio,
        p3DailyBonus: c.p3_daily_bonus ?? c.daily_earnings_payout_rate,
        dailyStarTiers: [...(c.daily_star_tiers || [])],
        salaryCapMultiplier: c.salary_cap_multiplier ?? 3,
        targetSalaryMultiplier: c.target_salary_multiplier ?? 0.95,
        targetFactor: c.target_factor ?? 5,
        dailyThresholdDivisor: c.daily_threshold_divisor ?? 30,
        enabled: c.enabled,
      })
    }
  }, [configResp])

  const saveMutation = useMutation({
    mutationFn: (payload) => incentiveConfigService.updateForBranch(selectedBranchId, payload),
    onSuccess: () => {
      toast.success('Incentive config updated')
      queryClient.invalidateQueries({ queryKey: ['incentive-config', selectedBranchId] })
    },
    onError: (e) =>
      toast.error(e?.response?.data?.error?.message || 'Failed to update incentive config'),
  })

  const resetMutation = useMutation({
    mutationFn: () => incentiveConfigService.resetForBranch(selectedBranchId),
    onSuccess: () => {
      toast.success('Reset to defaults')
      queryClient.invalidateQueries({ queryKey: ['incentive-config', selectedBranchId] })
    },
    onError: (e) =>
      toast.error(e?.response?.data?.error?.message || 'Failed to reset incentive config'),
  })

  const updateDraft = (patch) => setDraft((d) => ({ ...d, ...patch }))

  const updateStarTier = (listKey, idx, key, value) => {
    setDraft((d) => {
      const tiers = d[listKey].map((t, i) => (i === idx ? { ...t, [key]: num(value) } : t))
      return { ...d, [listKey]: tiers }
    })
  }

  const addStarTier = (listKey) => {
    setDraft((d) => ({
      ...d,
      [listKey]: [...d[listKey], { minStars: 0, rate: 0 }],
    }))
  }

  const removeStarTier = (listKey, idx) => {
    setDraft((d) => ({ ...d, [listKey]: d[listKey].filter((_, i) => i !== idx) }))
  }

  if (!isOwner) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-gray-500">
          Owner access required to view or edit staff incentive configuration.
        </CardContent>
      </Card>
    )
  }

  if (isError) {
    return <p className="py-8 text-center text-red-500">Could not load the incentive rules.</p>
  }

  if (isLoading || !draft) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  const row = (label, hint, key, step, onChange) => (
    <Row label={label} hint={hint}>
      <Input className="h-9 text-right" type="number" step={step} aria-label={label} value={draft[key]} onChange={onChange || ((e) => updateDraft({ [key]: num(e.target.value) }))} />
    </Row>
  )

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>Staff incentive rules</CardTitle>
      </CardHeader>

      <div className="flex flex-wrap items-end justify-between gap-3 border-y bg-gray-50 px-6 py-3">
        <div className="space-y-1">
          <Label className="block text-xs text-gray-600">Branch</Label>
          <SearchableSelect
            options={branches.map((b) => ({ value: b.branch_id || b.id, label: b.name }))}
            value={selectedBranchId}
            onChange={setSelectedBranchId}
            placeholder="Select branch"
            triggerClassName="w-[300px] bg-white"
          />
        </div>
        <label className="flex h-9 items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="h-4 w-4 rounded" checked={!!draft.enabled} onChange={() => updateDraft({ enabled: !draft.enabled })} />
          Give incentives in this branch
        </label>
      </div>

      <CardContent className="space-y-4 pt-4">
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <Section title="Monthly target">
            {row('Salary multiplier', 'Target = salary × this × factor', 'targetSalaryMultiplier', '0.0001')}
            {row('Target factor', null, 'targetFactor', '0.01', (e) => updateDraft({ targetFactor: num(e.target.value), p1RevenueMultiplier: num(e.target.value) * (draft.targetSalaryMultiplier || 0.95) }))}
            {row('Achievement rate', 'Bonus when met: 0.1 means 10%', 'p1PayoutRate', '0.0001')}
          </Section>

          <Section title="Daily earnings bonus">
            {row('Salary cap multiplier', null, 'salaryCapMultiplier', '0.01')}
            {row('Daily threshold ratio', null, 'p3DailyThresholdRatio', '0.0001')}
            {row('Threshold divisor', 'Days', 'dailyThresholdDivisor', '1')}
            {row('Payout rate', 'Of that day\'s earnings: 0.05 means 5%', 'p3DailyBonus', '0.0001')}
          </Section>

          <Tiers
            title="Monthly star tiers"
            starsLabel="Stars at least"
            rateLabel="× monthly earnings"
            tiers={draft.p2Tiers}
            onAdd={() => addStarTier('p2Tiers')}
            onChange={(i, key, value) => updateStarTier('p2Tiers', i, key, value)}
            onRemove={(i) => removeStarTier('p2Tiers', i)}
          />
          <Tiers
            title="Daily star tiers"
            starsLabel="Stars in a day at least"
            rateLabel="× that day's earnings"
            tiers={draft.dailyStarTiers}
            onAdd={() => addStarTier('dailyStarTiers')}
            onChange={(i, key, value) => updateStarTier('dailyStarTiers', i, key, value)}
            onRemove={(i) => removeStarTier('dailyStarTiers', i)}
          />
        </div>

        <div className="flex items-center justify-end gap-2 border-t pt-4">
          <Button
            variant="outline"
            onClick={async () => {
              if (await confirmAction('Reset incentive config for this branch to defaults?')) {
                resetMutation.mutate()
              }
            }}
            disabled={resetMutation.isPending}
          >
            <RotateCcw className="mr-1 h-4 w-4" /> Reset to defaults
          </Button>
          <Button
            onClick={() => saveMutation.mutate({
              ...draft,
              p1RevenueMultiplier: (draft.targetSalaryMultiplier || 0.95) * (draft.targetFactor || 5),
              dailyEarningsPayoutRate: draft.p3DailyBonus,
            })}
            disabled={saveMutation.isPending}
          >
            {saveMutation.isPending ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Save className="mr-1 h-4 w-4" />}
            Save changes
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

import { Target } from 'lucide-react'
import SectionCard from './SectionCard'

export default function StarTarget({ target, className }) {
  if (!target) return null
  const { earned, goal } = target
  const pct = goal > 0 ? Math.min(100, Math.round((earned / goal) * 100)) : 0
  return (
    <SectionCard className={className} icon={Target} title="Monthly target" subtitle="Star points this month">
      <p className="text-3xl font-extrabold tabular-nums text-foreground">
        {earned}
        {goal > 0 && <span className="text-base font-semibold text-muted-foreground"> / {goal} stars</span>}
      </p>
      {goal > 0 ? (
        <>
          <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="mt-3 h-3 overflow-hidden rounded-full bg-secondary">
            <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-sm text-muted-foreground">{earned >= goal ? 'Target reached. Well done!' : `${Math.round((goal - earned) * 100) / 100} to go (${pct}% done)`}</p>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">No target has been set.</p>
      )}
    </SectionCard>
  )
}

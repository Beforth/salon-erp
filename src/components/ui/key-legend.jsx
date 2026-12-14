import { Kbd } from '@/components/ui/kbd'

/** One line of keyboard hints under a listing. items: [['↑↓', 'move'], ['Enter', 'open']] (a key may be an array). */
export function KeyLegend({ items, className = '' }) {
  return (
    <div className={`hidden flex-wrap items-center gap-x-4 gap-y-1 px-1 text-[11px] text-muted-foreground lg:flex ${className}`}>
      {items.map(([keys, label]) => (
        <span key={label}>{[].concat(keys).map((k) => <Kbd key={k} className="mr-0.5">{k}</Kbd>)} {label}</span>
      ))}
    </div>
  )
}

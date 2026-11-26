import { useEffect, useRef, useState } from 'react'
import { ChevronDown, Tag } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Category filter as a checklist. A ticked category is included; unticking it excludes it.
 * Everything starts ticked (= all categories). `excluded` is the list of ids that are unticked.
 *   categories: [{ id, name, is_active }]     onChange(nextExcludedIds)
 */
export default function CategoryFilter({ categories, excluded, onChange }) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey) }
  }, [open])

  const toggle = (id) => onChange(excluded.includes(id) ? excluded.filter((x) => x !== id) : [...excluded, id])

  const ticked = categories.filter((c) => !excluded.includes(c.id)).length
  const label = excluded.length === 0 || categories.length === 0
    ? 'All categories'
    : ticked === 0 ? 'No categories' : `${ticked} of ${categories.length} categories`
  const filtered = excluded.length > 0

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(
          'flex h-9 min-w-[170px] items-center justify-between gap-2 rounded-md border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
          filtered && 'border-primary text-primary'
        )}
      >
        <span className="flex items-center gap-1.5 truncate"><Tag className="h-3.5 w-3.5 shrink-0" />{label}</span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 transition-transform', open && 'rotate-180')} />
      </button>

      {open && (
        <div role="dialog" aria-label="Filter by category" className="absolute left-0 z-50 mt-1 w-[260px] rounded-md border bg-popover p-2 shadow-lg">
          <div className="flex items-center justify-between px-1 pb-1.5 text-xs">
            <span className="font-medium text-muted-foreground">Tick the categories to show</span>
            <span className="space-x-2">
              <button type="button" onClick={() => onChange([])} className="text-primary hover:underline">All</button>
              <button type="button" onClick={() => onChange(categories.map((c) => c.id))} className="text-primary hover:underline">None</button>
            </span>
          </div>
          <ul className="max-h-64 overflow-y-auto">
            {categories.map((c) => {
              const on = !excluded.includes(c.id)
              return (
                <li key={c.id}>
                  <label className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1.5 text-sm hover:bg-secondary/60">
                    <input type="checkbox" checked={on} onChange={() => toggle(c.id)} className="h-4 w-4 shrink-0 accent-primary" />
                    <span className={cn('min-w-0 flex-1 truncate', !on && 'text-muted-foreground line-through', !c.is_active && 'italic')} title={c.name}>
                      {c.name}{!c.is_active && <span className="ml-1 text-[10px] not-italic">(inactive)</span>}
                    </span>
                  </label>
                </li>
              )
            })}
            {categories.length === 0 && <li className="px-1 py-3 text-center text-xs text-muted-foreground">No categories yet.</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

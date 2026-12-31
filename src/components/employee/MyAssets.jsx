import { useQuery } from '@tanstack/react-query'
import { Package } from 'lucide-react'
import SectionCard from './SectionCard'
import { apiError } from './format'
import { myScreenService } from '@/services/myScreen.service'
import { formatCurrency } from '@/lib/utils'

const givenOn = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })

/** Salon items the signed-in person is holding right now. */
export default function MyAssets() {
  const { data, isLoading, error } = useQuery({ queryKey: ['my-assets'], queryFn: myScreenService.getAssets })
  const items = data?.data || []
  const total = items.reduce((sum, item) => sum + item.amount * item.quantity, 0)

  return (
    <SectionCard
      icon={Package}
      title="Items with you"
      subtitle="Given to you by the salon"
      aside={items.length > 0 && <span className="text-lg font-extrabold tabular-nums text-foreground">{formatCurrency(total)}</span>}
    >
      {!items.length && (
        <p className="py-4 text-center text-sm text-muted-foreground">
          {isLoading ? 'Loading…' : error ? apiError(error, 'Could not load your items.') : 'No items are recorded with you.'}
        </p>
      )}
      <ul className="divide-y">
        {items.map((item) => (
          <li key={item.name} className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">{item.name}</p>
              <p className="text-xs text-muted-foreground">
                Qty {item.quantity}{item.given_on && ` · given ${givenOn(item.given_on)}`}
              </p>
            </div>
            <span className="shrink-0 text-sm font-semibold tabular-nums">{formatCurrency(item.amount * item.quantity)}</span>
          </li>
        ))}
      </ul>
    </SectionCard>
  )
}

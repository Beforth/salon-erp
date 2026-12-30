import { Megaphone } from 'lucide-react'
import SectionCard from './SectionCard'

export default function Notices({ notices }) {
  if (!notices?.length) return null
  return (
    <SectionCard icon={Megaphone} title="Notices" subtitle="From your salon">
      <ul className="max-h-56 divide-y overflow-y-auto">
        {notices.map((n) => (
          <li key={n.id} className="py-2.5 first:pt-0 last:pb-0">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold text-foreground">{n.title}</p>
              <span className="shrink-0 text-xs text-muted-foreground">{new Date(n.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
            </div>
            <p className="mt-0.5 whitespace-pre-line text-sm text-muted-foreground">{n.message}</p>
          </li>
        ))}
      </ul>
    </SectionCard>
  )
}

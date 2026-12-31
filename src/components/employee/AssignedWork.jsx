import { useQuery } from '@tanstack/react-query'
import { ClipboardList } from 'lucide-react'
import SectionCard from './SectionCard'
import { myScreenService } from '@/services/myScreen.service'

const ordinal = (n) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`

/** One sentence about the employee's own place; never who else is in line. */
function placeText({ state, position }) {
  if (state === 'waiting') {
    const ahead = position - 1
    return `You're ${ordinal(position)} in line. ${ahead ? `${ahead} ${ahead === 1 ? 'person is' : 'people are'} ahead of you.` : "You're next."}`
  }
  if (state === 'not_in_queue') return 'Punch in to get your place.'
  if (state === 'busy') return "You're with a customer."
  return 'You get your place again when you are free.'
}

const STATUS = {
  waiting: ['Free', 'bg-emerald-100 text-emerald-800'],
  busy: ['Busy', 'bg-amber-100 text-amber-800'],
  on_break: ['On break', 'bg-sky-100 text-sky-800'],
  not_in_queue: ['Not punched in', 'bg-gray-100 text-gray-700'],
}

/** The employee's own place and the work given to them right now. */
export default function AssignedWork() {
  const { data } = useQuery({ queryKey: ['my-assigned-work'], queryFn: myScreenService.getAssignedWork, refetchInterval: 30_000 })
  const mine = data?.data
  if (!mine) return null
  const { work } = mine
  const [status, tone] = STATUS[mine.state] || [String(mine.state || '').replace(/_/g, ' '), 'bg-gray-100 text-gray-700']
  return (
    <SectionCard icon={ClipboardList} title="Work assigned to me" subtitle="Right now" aside={<span className={`rounded-full px-3 py-1 text-xs font-bold ${tone}`}>{status}</span>}>
      <p className="mb-3 rounded-xl bg-accent px-3 py-2.5 text-sm font-semibold text-foreground">{placeText(mine)}</p>
      {!work.length ? (
        <p className="py-2 text-sm text-muted-foreground">No work assigned right now.</p>
      ) : (
        <ul className="divide-y">
          {work.map((w) => (
            <li key={w.token_number} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
              <span className="rounded-xl bg-accent px-3 py-2 text-base font-extrabold text-primary">Token {w.token_number}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-foreground">{w.services.join(', ')}</p>
                {w.customer_name && <p className="text-xs text-muted-foreground">{w.customer_name}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

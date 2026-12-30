import { ChevronDown } from 'lucide-react'
import TokenAssignmentList from '@/components/tokens/TokenAssignmentList'

const itemName = (it) => (it.kind === 'package' ? `📦 ${it.name || it.service_name}` : (it.name || it.service_name))

/** A token card's services, packages and staff: one summary line until the arrow is clicked. */
export default function TokenDetails({ token, open, onToggle, onAction, busy }) {
  const items = token.services_requested || []
  const assignments = token.assignments || []
  if (!items.length && !token.notes) return null
  const names = [...new Set(assignments.filter((a) => a.employee && a.status !== 'done').map((a) => a.employee.full_name))]
  const waiting = assignments.filter((a) => a.status === 'waiting').length

  return (
    <div className="mt-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full items-center gap-2 rounded-md border bg-gray-50 px-2 py-1.5 text-left text-xs hover:bg-gray-100"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-gray-700">{items.map(itemName).join(', ') || 'Notes'}</span>
          {(names.length > 0 || waiting > 0) && (
            <span className="block truncate">
              <span className="font-medium text-emerald-700">{names.join(', ')}</span>
              {names.length > 0 && waiting > 0 && ' · '}
              {waiting > 0 && <span className="font-medium text-amber-700">{waiting} waiting</span>}
            </span>
          )}
        </span>
        <ChevronDown className={`h-4 w-4 shrink-0 text-gray-500 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <>
          {token.notes && <div className="mt-2 text-xs italic text-gray-500">"{token.notes}"</div>}
          <TokenAssignmentList assignments={assignments} onAction={onAction} busy={busy} />
        </>
      )}
    </div>
  )
}

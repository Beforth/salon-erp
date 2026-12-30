import { Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'

const LABEL = { assigned: 'Serving', waiting: 'Waiting', done: 'Done' }
const TONE = { assigned: 'text-emerald-700', waiting: 'text-amber-700', done: 'text-gray-400' }

/**
 * Who is doing each service on a token. `onAction(action, row)` adds the buttons:
 * 'done' and 'refuse' for one person, 'choose' to pick or change the staff, 'retry' for the whole token.
 */
export default function TokenAssignmentList({ assignments = [], onAction, busy = false }) {
  if (!assignments.length) return null
  const serving = assignments.some((a) => a.status === 'assigned')
  const passed = !serving && assignments.some((a) => a.status === 'waiting' && a.passed)

  return (
    <div className="mt-2 space-y-1.5 rounded-md border bg-gray-50 p-2 text-xs">
      {assignments.map((a) => (
        <div key={a.id}>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-gray-700">{a.service_name}</span>
            <span className={`shrink-0 font-medium ${TONE[a.status]}`}>
              {LABEL[a.status]}{a.employee ? ` · ${a.employee.full_name}` : ''}
            </span>
          </div>
          {onAction && a.status === 'assigned' && (
            <div className="mt-1 flex justify-end gap-1.5">
              <Button type="button" size="sm" variant="ghost" className="h-6 w-6 p-0" title="Edit staff" aria-label={`Edit staff for ${a.service_name}`} disabled={busy} onClick={() => onAction('choose', a)}>
                <Pencil className="h-3.5 w-3.5" />
              </Button>
              <Button type="button" size="sm" className="h-6 px-2 text-xs" disabled={busy} onClick={() => onAction('done', a)}>
                Done
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-xs" disabled={busy} onClick={() => onAction('refuse', a)}>
                Pass to next
              </Button>
            </div>
          )}
          {onAction && a.status === 'waiting' && (
            <div className="mt-1 flex justify-end">
              <Button type="button" size="sm" variant="outline" className="h-6 px-2 text-xs" disabled={busy} onClick={() => onAction('choose', a)}>
                Choose staff
              </Button>
            </div>
          )}
        </div>
      ))}
      {passed && onAction && (
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" disabled={busy} onClick={() => onAction('retry')}>
          Ask again
        </Button>
      )}
    </div>
  )
}

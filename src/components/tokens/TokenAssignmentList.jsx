import { Button } from '@/components/ui/button'

const LABEL = { assigned: 'Serving', waiting: 'Waiting', done: 'Done' }
const TONE = { assigned: 'text-emerald-700', waiting: 'text-amber-700', done: 'text-gray-400' }

/** Who is doing each service on a token. `onAction('done' | 'refuse' | 'retry')` adds the buttons. */
export default function TokenAssignmentList({ assignments = [], onAction, busy = false }) {
  if (!assignments.length) return null
  const serving = assignments.find((a) => a.status === 'assigned')
  const passed = !serving && assignments.some((a) => a.status === 'waiting' && a.passed)

  return (
    <div className="mt-2 rounded-md border bg-gray-50 p-2 text-xs">
      {assignments.map((a) => (
        <div key={a.id} className="flex items-center justify-between gap-2">
          <span className="truncate text-gray-700">{a.service_name}</span>
          <span className={`shrink-0 font-medium ${TONE[a.status]}`}>
            {LABEL[a.status]}{a.employee ? ` · ${a.employee.full_name}` : ''}
          </span>
        </div>
      ))}
      {passed && onAction && (
        <Button type="button" size="sm" variant="outline" className="mt-2 h-7 text-xs" disabled={busy} onClick={() => onAction('retry')}>
          Ask again
        </Button>
      )}
      {serving && onAction && (
        <div className="mt-2 flex gap-2">
          <Button type="button" size="sm" className="h-7 text-xs" disabled={busy} onClick={() => onAction('done')}>
            Done
          </Button>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" disabled={busy} onClick={() => onAction('refuse')}>
            Pass to next
          </Button>
        </div>
      )}
    </div>
  )
}

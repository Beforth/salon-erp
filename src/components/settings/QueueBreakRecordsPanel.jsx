import { useState } from 'react'
import { Coffee, History } from 'lucide-react'
import { OverrideLog } from './QueueLog'
import { BreakLog } from './BreakLog'

const VIEWS = [
  { key: 'queue', label: 'Queue', icon: History },
  { key: 'breaks', label: 'Breaks', icon: Coffee },
]

/** Queue records first; a switch at the top shows the break records instead. */
export default function QueueBreakRecordsPanel() {
  const [view, setView] = useState('queue')
  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-lg border bg-gray-100 p-1">
        {VIEWS.map(({ key, label, icon: Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setView(key)}
            className={`flex items-center gap-2 rounded-md px-4 py-1.5 text-sm font-medium transition-colors ${view === key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
          >
            <Icon className="h-4 w-4" />{label}
          </button>
        ))}
      </div>
      {view === 'queue' ? <OverrideLog /> : <BreakLog />}
    </div>
  )
}

import { CheckCircle, AlertTriangle, Lock } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatCurrency } from '@/lib/utils'

export const CLOSE_STATUS = {
  balanced: { label: 'Balanced', tone: 'bg-emerald-100 text-emerald-800', icon: CheckCircle },
  surplus: { label: 'Extra cash', tone: 'bg-sky-100 text-sky-800', icon: AlertTriangle },
  shortage: { label: 'Short', tone: 'bg-red-100 text-red-700', icon: AlertTriangle },
}

const time = (t) => (t ? new Date(t).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '')

/** "₹50 short" / "₹200 extra" / "Balanced". */
export function closeResult(close) {
  if (close.status === 'balanced') return 'Balanced'
  return close.status === 'shortage' ? `${formatCurrency(Math.abs(close.difference))} short` : `${formatCurrency(close.difference)} extra`
}

/**
 * The saved count of the day. Figures are the ones saved at the moment of counting, so a bill edited later
 * does not change what was checked. Without figures (blind count) only the count itself is shown.
 */
export default function DayClosePanel({ close, showFigures }) {
  const look = showFigures ? CLOSE_STATUS[close.status] || CLOSE_STATUS.balanced : null
  const Icon = look?.icon || Lock
  const notes = Object.entries(close.denominations || {}).filter(([, n]) => Number(n) > 0).sort(([a], [b]) => Number(b) - Number(a))

  return (
    <Card className={showFigures && close.status === 'shortage' ? 'border-red-300' : ''}>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Icon className={`h-5 w-5 ${showFigures && close.status === 'shortage' ? 'text-red-600' : 'text-emerald-600'}`} />
            Day closed
          </CardTitle>
          {look && <span className={`rounded-full px-3 py-1 text-sm font-semibold ${look.tone}`}>{closeResult(close)}</span>}
        </div>
        <p className="text-sm text-gray-500">
          Counted by {close.counted_by || 'someone'}{close.counted_at ? ` on ${time(close.counted_at)}` : ''}. Counting again replaces this count.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className={`grid gap-3 ${showFigures ? 'grid-cols-2 md:grid-cols-4' : 'grid-cols-1 sm:grid-cols-2'}`}>
          {showFigures && <Figure label="Opening balance" value={formatCurrency(close.opening_balance)} />}
          {showFigures && <Figure label="Expected in drawer" value={formatCurrency(close.expected_cash)} />}
          <Figure label="Counted" value={formatCurrency(close.actual_cash)} strong />
          {showFigures && (
            <Figure
              label="Difference"
              value={`${close.difference > 0 ? '+' : ''}${formatCurrency(close.difference)}`}
              tone={close.status === 'shortage' ? 'text-red-600' : close.status === 'surplus' ? 'text-sky-700' : 'text-emerald-700'}
            />
          )}
          {!showFigures && <Figure label="Status" value="Count submitted" />}
        </div>
        {notes.length > 0 && (
          <p className="text-xs text-gray-500">
            Notes and coins: {notes.map(([d, n]) => `₹${d} × ${n}`).join(' · ')}
          </p>
        )}
        {close.notes && <p className="text-sm text-gray-700"><span className="text-gray-500">Note:</span> {close.notes}</p>}
      </CardContent>
    </Card>
  )
}

function Figure({ label, value, tone = '', strong = false }) {
  return (
    <div className="rounded-lg border bg-gray-50 px-3 py-2">
      <p className="text-xs text-gray-500">{label}</p>
      <p className={`tabular-nums ${strong ? 'text-xl font-bold' : 'text-lg font-semibold'} ${tone}`}>{value}</p>
    </div>
  )
}

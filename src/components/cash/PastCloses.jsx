import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { History, Loader2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatCurrency } from '@/lib/utils'
import { cashService } from '@/services/cash.service'
import { CLOSE_STATUS, closeResult } from '@/components/cash/DayClosePanel'

const today = () => new Date().toISOString().slice(0, 10)
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10)
const shortDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** Every saved count of the branch: what was expected, what was counted, and what was short or extra. */
export default function PastCloses({ branchId, onOpenDay }) {
  const [from, setFrom] = useState(daysAgo(30))
  const [to, setTo] = useState(today())
  const { data, isLoading } = useQuery({
    queryKey: ['cash-closes', branchId || 'all', from, to],
    queryFn: () => cashService.getCloses({ branch_id: branchId || undefined, start_date: from, end_date: to }),
    enabled: !!from && !!to && from <= to,
  })
  const closes = data?.data?.closes || []
  const t = data?.data?.totals

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2"><History className="h-5 w-5" />Past closes</CardTitle>
            <p className="text-sm text-gray-500">Each day's count against what should have been in the drawer. Click a day to open it.</p>
          </div>
          <div className="flex items-end gap-2">
            <div><Label className="text-xs">From</Label><Input type="date" className="h-9 w-[150px]" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></div>
            <div><Label className="text-xs">To</Label><Input type="date" className="h-9 w-[150px]" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></div>
          </div>
        </div>
        {t && t.days > 0 && (
          <div className="flex flex-wrap gap-2 pt-2 text-sm">
            <span className="rounded-full bg-secondary px-3 py-1">{t.days} day{t.days === 1 ? '' : 's'} counted</span>
            <span className="rounded-full bg-red-100 px-3 py-1 font-semibold text-red-700">Short {formatCurrency(Math.abs(t.shortage))} on {t.shortage_days} day{t.shortage_days === 1 ? '' : 's'}</span>
            <span className="rounded-full bg-sky-100 px-3 py-1 font-semibold text-sky-800">Extra {formatCurrency(t.surplus)} on {t.surplus_days} day{t.surplus_days === 1 ? '' : 's'}</span>
          </div>
        )}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : closes.length === 0 ? (
          <p className="py-8 text-center text-sm text-gray-500">No cash was counted in these dates.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  {['Date', ...(branchId ? [] : ['Branch']), 'Opening', 'Expected', 'Counted', 'Result', 'Counted by', 'Note'].map((h, i) => (
                    <TableHead key={h} className={`whitespace-nowrap ${['Opening', 'Expected', 'Counted'].includes(h) ? 'text-right' : ''} ${i === 0 ? '' : ''}`}>{h}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {closes.map((c) => {
                  const look = CLOSE_STATUS[c.status] || CLOSE_STATUS.balanced
                  return (
                    <TableRow key={c.id} className="cursor-pointer hover:bg-gray-50" onClick={() => onOpenDay?.(c)}>
                      <TableCell className="whitespace-nowrap font-medium">{shortDate(c.date)}</TableCell>
                      {!branchId && <TableCell className="whitespace-nowrap">{c.branch_name}</TableCell>}
                      <TableCell className="text-right tabular-nums">{formatCurrency(c.opening_balance)}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCurrency(c.expected_cash)}</TableCell>
                      <TableCell className="text-right tabular-nums font-semibold">{formatCurrency(c.actual_cash)}</TableCell>
                      <TableCell><span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${look.tone}`}>{closeResult(c)}</span></TableCell>
                      <TableCell className="whitespace-nowrap text-gray-600">{c.counted_by || '-'}</TableCell>
                      <TableCell className="max-w-[220px] truncate text-gray-500" title={c.notes || ''}>{c.notes || '-'}</TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

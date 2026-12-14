import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Loader2, Printer, ExternalLink } from 'lucide-react'
import { billService } from '@/services/bill.service'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { printThermalReceipt } from '@/components/ThermalReceipt'
import { formatCurrency, formatDateTime, formatDateTimeStored } from '@/lib/utils'

const STATUS_TONE = { completed: 'bg-emerald-100 text-emerald-700', pending: 'bg-amber-100 text-amber-700', partial: 'bg-amber-100 text-amber-700', cancelled: 'bg-red-100 text-red-700' }

const Field = ({ label, children }) => (
  <div>
    <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
    <div className="mt-0.5 font-medium">{children || '—'}</div>
  </div>
)

/** The whole bill in a modal, so a report row can be checked without leaving the page. */
export default function BillPreviewDialog({ billId, returnTo, onClose }) {
  const navigate = useNavigate()
  // A key of its own: the bill page caches the same bill in a different shape under ['bill', id].
  const { data: bill, isLoading, error } = useQuery({
    queryKey: ['bill-preview', billId],
    queryFn: () => billService.getBillById(billId).then((r) => r.data),
    enabled: Boolean(billId),
  })
  const items = bill?.items || []
  const payments = bill?.payments || []
  const paid = payments.reduce((n, p) => n + Number(p.amount || 0), 0)
  const due = Math.max(0, Number(bill?.total_amount || 0) - paid)

  return (
    <Dialog open={Boolean(billId)} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {bill ? `Bill ${bill.bill_number}` : 'Bill'}
            {bill?.book_number && <span className="text-sm font-normal text-muted-foreground">(No. {bill.book_number})</span>}
            {bill && <Badge className={`${STATUS_TONE[bill.status] || ''} border-0 uppercase`}>{bill.status}</Badge>}
          </DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : error || !bill ? (
          <p role="alert" className="py-6 text-center text-sm text-destructive">Could not load this bill.</p>
        ) : (
          <div className="space-y-5 text-sm">
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-lg border p-3"><div className="text-[11px] uppercase text-muted-foreground">Total</div><div className="text-xl font-bold tabular-nums">{formatCurrency(bill.total_amount)}</div></div>
              <div className="rounded-lg border p-3"><div className="text-[11px] uppercase text-muted-foreground">Paid</div><div className="text-xl font-bold tabular-nums text-emerald-600">{formatCurrency(paid)}</div></div>
              <div className="rounded-lg border p-3"><div className="text-[11px] uppercase text-muted-foreground">Balance due</div><div className={`text-xl font-bold tabular-nums ${due > 0 ? 'text-amber-600' : ''}`}>{formatCurrency(due)}</div></div>
            </div>

            <div className="grid grid-cols-2 gap-4 rounded-lg border p-4 sm:grid-cols-3">
              <Field label="Customer">{bill.customer?.customer_name}</Field>
              <Field label="Phone">{bill.customer?.phone_masked}</Field>
              <Field label="Branch">{bill.branch?.branch_name || bill.branch?.name}</Field>
              <Field label="Bill date">{formatDateTimeStored(bill.bill_date)}</Field>
              <Field label="Created on">{bill.created_at ? formatDateTime(bill.created_at) : null}</Field>
              <Field label="Billed by">{bill.created_by?.full_name}</Field>
              {bill.notes && <div className="col-span-full"><Field label="Notes">{bill.notes}</Field></div>}
            </div>

            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-left">
                <thead className="bg-muted/50 text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2">#</th><th className="px-3 py-2">Description</th><th className="px-3 py-2 text-right">Qty</th>
                    <th className="px-3 py-2 text-right">Unit price</th><th className="px-3 py-2 text-right">Discount</th><th className="px-3 py-2 text-right">Total</th>
                    <th className="px-3 py-2">Served by</th><th className="px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((it, i) => (
                    <tr key={it.item_id} className="border-t">
                      <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                      <td className="px-3 py-2"><div className="font-medium">{it.item_name}</div><div className="text-xs capitalize text-muted-foreground">{it.item_type}</div></td>
                      <td className="px-3 py-2 text-right tabular-nums">{it.quantity}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{formatCurrency(it.unit_price)}</td>
                      <td className={`px-3 py-2 text-right tabular-nums ${Number(it.discount_amount) > 0 ? 'text-red-600' : 'text-muted-foreground'}`}>{Number(it.discount_amount) > 0 ? `-${formatCurrency(it.discount_amount)}` : '-'}</td>
                      <td className="px-3 py-2 text-right font-medium tabular-nums">{formatCurrency(it.total_price)}</td>
                      <td className="px-3 py-2">{it.employee_name || '—'}</td>
                      <td className="px-3 py-2 capitalize">{it.status || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="space-y-1 border-t bg-muted/30 px-3 py-2 text-right tabular-nums">
                <div className="flex justify-end gap-8 text-muted-foreground"><span>Subtotal</span><span className="w-24">{formatCurrency(bill.subtotal)}</span></div>
                {Number(bill.discount_amount) > 0 && <div className="flex justify-end gap-8 text-muted-foreground"><span>Discount</span><span className="w-24">-{formatCurrency(bill.discount_amount)}</span></div>}
                {Number(bill.tax_amount) > 0 && <div className="flex justify-end gap-8 text-muted-foreground"><span>Tax</span><span className="w-24">{formatCurrency(bill.tax_amount)}</span></div>}
                <div className="flex justify-end gap-8 text-base font-semibold"><span>Total amount</span><span className="w-24 text-primary">{formatCurrency(bill.total_amount)}</span></div>
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Payment details</div>
              <div className="divide-y rounded-lg border">
                {payments.length === 0 ? <div className="px-3 py-2 text-muted-foreground">No payment recorded.</div> : payments.map((p, i) => (
                  <div key={i} className="flex items-center justify-between px-3 py-2">
                    <span className="capitalize">{p.payment_mode}{p.upi_account_name ? <span className="text-muted-foreground"> · {p.upi_account_name}</span> : null}</span>
                    <span className="font-medium tabular-nums">{formatCurrency(p.amount)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => printThermalReceipt(bill)}><Printer className="mr-2 h-4 w-4" />Print</Button>
              <Button size="sm" onClick={() => navigate(`/bills/${billId}${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`)}><ExternalLink className="mr-2 h-4 w-4" />Open bill page</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

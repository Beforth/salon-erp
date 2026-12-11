import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { Loader2, Printer, ExternalLink } from 'lucide-react'
import { billService } from '@/services/bill.service'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { printThermalReceipt } from '@/components/ThermalReceipt'
import { formatCurrency, formatDateTimeStored } from '@/lib/utils'

/** A bill at a glance in a modal, so a report row can be checked without leaving the page. */
export default function BillPreviewDialog({ billId, returnTo, onClose }) {
  const navigate = useNavigate()
  const { data: bill, isLoading, error } = useQuery({
    queryKey: ['bill', billId],
    queryFn: () => billService.getBillById(billId).then((r) => r.data),
    enabled: Boolean(billId),
  })
  const items = bill?.items || []
  const staff = (it) => it.employee_name || ''

  return (
    <Dialog open={Boolean(billId)} onOpenChange={(o) => { if (!o) onClose() }}>
      <DialogContent className="max-h-[85vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{bill ? `Bill ${bill.bill_number}` : 'Bill'}</DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : error || !bill ? (
          <p role="alert" className="py-6 text-center text-sm text-destructive">Could not load this bill.</p>
        ) : (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground">
              <span>Date</span><span className="text-right text-foreground">{formatDateTimeStored(bill.bill_date)}</span>
              {bill.book_number && (<><span>Book</span><span className="text-right text-foreground">{bill.book_number}</span></>)}
              <span>Customer</span><span className="text-right text-foreground">{bill.customer?.customer_name || '—'}</span>
              <span>Branch</span><span className="text-right text-foreground">{bill.branch?.branch_name || bill.branch?.name || '—'}</span>
            </div>
            <div className="divide-y rounded-lg border">
              {items.map((it) => (
                <div key={it.item_id} className="flex items-start justify-between gap-3 px-3 py-2">
                  <div className="min-w-0">
                    <div className="font-medium">{it.item_name}{it.quantity > 1 ? ` × ${it.quantity}` : ''}</div>
                    {staff(it) && <div className="text-xs text-muted-foreground">{staff(it)}</div>}
                  </div>
                  <div className="shrink-0 tabular-nums">{formatCurrency(it.total_price)}</div>
                </div>
              ))}
            </div>
            <div className="space-y-1 tabular-nums">
              {Number(bill.discount_amount) > 0 && <div className="flex justify-between text-muted-foreground"><span>Discount</span><span>-{formatCurrency(bill.discount_amount)}</span></div>}
              {Number(bill.tax_amount) > 0 && <div className="flex justify-between text-muted-foreground"><span>Tax</span><span>{formatCurrency(bill.tax_amount)}</span></div>}
              <div className="flex justify-between text-base font-semibold"><span>Total</span><span>{formatCurrency(bill.total_amount)}</span></div>
              {(bill.payments || []).map((p, i) => (
                <div key={i} className="flex justify-between text-muted-foreground"><span className="capitalize">{p.payment_mode}</span><span>{formatCurrency(p.amount)}</span></div>
              ))}
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => printThermalReceipt(bill)}><Printer className="mr-2 h-4 w-4" />Print</Button>
              <Button size="sm" onClick={() => navigate(`/bills/${billId}${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ''}`)}><ExternalLink className="mr-2 h-4 w-4" />Open bill</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

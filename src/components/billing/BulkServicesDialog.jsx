import { useEffect, useRef, useState } from 'react'
import { Plus, ShoppingCart, Star, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { NumberField, StaffRows } from '@/components/billing/ItemFields'
import QueueOverrideDialog from '@/components/modals/QueueOverrideDialog'
import { formatCurrency } from '@/lib/utils'

// A panel from the right, half the screen wide.
const panelCls = 'bottom-0 left-auto right-0 top-0 flex h-auto max-h-none w-full max-w-full translate-x-0 translate-y-0 flex-col gap-0 overflow-hidden rounded-none border-y-0 border-r-0 p-0 duration-300 data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right sm:w-1/2 sm:min-w-[520px] sm:max-w-[760px] sm:p-0'

// One column heading for the whole list; on a phone each box carries its own label instead.
const rowCls = 'grid grid-cols-4 items-center gap-x-2 gap-y-2 px-4 sm:grid-cols-[minmax(0,1fr)_5.25rem_3.5rem_4rem_5rem]'

const newRow = (service) => ({
  key: crypto.randomUUID(), service,
  price: String(service.price ?? 0), qty: '1', discountPercent: '', discountAmount: '',
  employeeIds: [''], suggested: null, reasons: {},
})

const lineTotal = (row) => {
  const gross = (Number(row.price) || 0) * (Number(row.qty) || 0)
  const off = Number(row.discountAmount) > 0
    ? Math.min(Number(row.discountAmount), gross)
    : Math.round((gross * (Number(row.discountPercent) || 0)) / 100)
  return gross - off
}

/**
 * The services being added, filled in together: price, quantity, discount and staff for each.
 * `services` is the list typed or clicked (null when closed); `onAdd(lines)` receives bill lines.
 */
export default function BulkServicesDialog({ services, employees, pickFromQueue, branchId, onAdd, onClose }) {
  const [rows, setRows] = useState([])
  const [asking, setAsking] = useState(null) // { key, slot, employeeId }
  const batch = useRef(0)
  const setRow = (key, change) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...(typeof change === 'function' ? change(r) : change) } : r)))

  // Each service starts with whoever is next in the queue, as the single pop-up does.
  useEffect(() => {
    const run = ++batch.current
    const list = (services || []).map(newRow)
    setRows(list)
    list.forEach(async (row) => {
      const next = await pickFromQueue(row.service.service_id, [])
      if (!next || batch.current !== run) return
      setRow(row.key, (r) => ({
        suggested: { employee_id: next.employee_id, full_name: next.full_name },
        employeeIds: r.employeeIds.some(Boolean) ? r.employeeIds : [next.employee_id],
      }))
    })
  }, [services])

  const nameOf = (id) => employees.find((e) => e.employee_id === id)?.full_name || 'this employee'
  const put = (key, slot, id) => setRow(key, (r) => ({ employeeIds: r.employeeIds.map((v, i) => (i === slot ? id : v)) }))
  const choose = (row, slot, id) => {
    // Anyone other than the next person in the queue needs a reason.
    if (id && row.suggested && id !== row.suggested.employee_id && !row.reasons[id]) return setAsking({ key: row.key, slot, employeeId: id })
    put(row.key, slot, id || '')
  }
  const fromQueue = async (row) => {
    const next = await pickFromQueue(row.service.service_id, row.employeeIds.filter(Boolean))
    if (!next) return toast.warning('No eligible employee in the check-in queue')
    setRow(row.key, (r) => ({ employeeIds: [...r.employeeIds.filter(Boolean), next.employee_id] }))
  }

  const toLines = (list) => list.map((r) => {
      const s = r.service
      const ids = r.employeeIds.filter(Boolean)
      const overridden = r.suggested && ids.find((id) => id !== r.suggested.employee_id && r.reasons[id])
      return {
        cart_id: crypto.randomUUID(),
        item_type: 'service',
        service_id: s.service_id,
        item_name: s.service_name,
        unit_price: parseFloat(r.price),
        quantity: parseInt(r.qty, 10),
        employee_ids: ids,
        employee_id: null,
        star_points: s.star_points ?? 0,
        tax_rate: s.tax_rate ?? 0,
        hsn_sac_code: s.hsn_sac_code || null,
        discount_percent: Number(r.discountAmount) > 0 ? 0 : Number(r.discountPercent) || 0,
        discount_amount_override: Number(r.discountAmount) > 0 ? Number(r.discountAmount) : undefined,
        is_multi_employee: s.is_multi_employee ?? false,
        employee_count: s.employee_count ?? null,
        item_status: ids.length ? 'completed' : 'pending',
        ...(overridden ? { queue_override: { ...r.reasons[overridden], suggested_employee_id: r.suggested.employee_id } } : {}),
      }
    })

  // Add these rows to the cart and take them off the list; the panel closes after the last one.
  const add = (list) => {
    if (list.some((r) => !(Number(r.price) > 0) || !(Number(r.qty) >= 1))) return toast.error('Every service needs a price and a quantity')
    onAdd(toLines(list))
    if (list.length === rows.length) return onClose()
    setRows((current) => current.filter((r) => !list.some((added) => added.key === r.key)))
  }

  const removeRow = (key) => (rows.length === 1 ? onClose() : setRows((list) => list.filter((r) => r.key !== key)))
  const unassigned = rows.filter((r) => !r.employeeIds.some(Boolean)).length
  const askingRow = rows.find((r) => r.key === asking?.key)
  const field = (row, name, label, extra) => (
    <NumberField label={label} labelCls="sm:sr-only" value={row[name]} onChange={(e) => setRow(row.key, { [name]: e.target.value })} {...extra} />
  )

  return (
    <Dialog open={!!services} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className={panelCls}
        onKeyDown={(e) => {
          if (e.altKey && e.key.toLowerCase() === 'q' && rows.length === 1) {
            e.preventDefault()
            return fromQueue(rows[0])
          }
          if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return
          const t = e.target
          if (t.tagName === 'BUTTON' || t.closest('[data-searchable-select-dropdown]') || asking) return
          e.preventDefault()
          add(rows)
        }}
      >
        <DialogHeader className="border-b px-4 py-4 pr-12">
          <DialogTitle>Add {rows.length} service{rows.length === 1 ? '' : 's'}</DialogTitle>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <div aria-hidden="true" className={`${rowCls} sticky top-0 z-10 hidden border-b bg-popover py-2 text-xs font-medium text-muted-foreground sm:grid`}>
            <span>Service</span><span>Price</span><span>Qty</span><span>Disc %</span><span>Disc ₹</span>
          </div>
          <div className="divide-y divide-slate-200">
            {rows.map((row) => (
              <section key={row.key} aria-label={row.service.service_name} className={`${rowCls} py-4`}>
                <div className="col-span-4 flex min-w-0 items-start gap-2 sm:col-span-1">
                  <span className="mt-0.5 shrink-0 rounded bg-secondary px-1.5 font-mono text-xs font-semibold">{row.service.code}</span>
                  <div className="min-w-0">
                    <h3 className="line-clamp-2 text-sm font-medium leading-snug" title={row.service.service_name}>{row.service.service_name}</h3>
                    <p className="flex items-center gap-2 text-xs">
                      <span className="font-semibold tabular-nums">{formatCurrency(lineTotal(row))}</span>
                      {(row.service.star_points ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-amber-600"><Star className="h-3 w-3 fill-amber-500" />{row.service.star_points}</span>
                      )}
                    </p>
                  </div>
                </div>
                {field(row, 'price', 'Price')}
                {field(row, 'qty', 'Qty', { min: 1, step: 1 })}
                {field(row, 'discountPercent', 'Disc %', { max: 100 })}
                {field(row, 'discountAmount', 'Disc ₹', { placeholder: '0' })}
                <div className="col-span-4 min-w-0 sm:col-span-3">
                  <StaffRows
                    inline
                    employees={employees}
                    ids={row.employeeIds}
                    onPick={(slot, value) => choose(row, slot, value)}
                    onAdd={() => setRow(row.key, (r) => ({ employeeIds: [...r.employeeIds, ''] }))}
                    onRemove={(slot) => setRow(row.key, (r) => ({ employeeIds: r.employeeIds.length > 1 ? r.employeeIds.filter((_, i) => i !== slot) : [''] }))}
                    actions={<Button type="button" variant="outline" size="icon" className="h-9 w-9 shrink-0 text-muted-foreground" title="Next from the queue" aria-label="Next from the queue" onClick={() => fromQueue(row)}><Users className="h-4 w-4" /></Button>}
                  />
                </div>
                <div className="col-span-4 flex items-center justify-end gap-2 self-start sm:col-span-2">
                  {rows.length > 1 && <Button type="button" className="h-9 flex-1 px-2" aria-label={`Add only ${row.service.service_name}`} title="Add only this one to the cart" onClick={() => add([row])}><ShoppingCart className="mr-1.5 h-4 w-4" />Add to cart</Button>}
                  <button type="button" className="grid h-9 w-6 shrink-0 place-items-center text-muted-foreground hover:text-red-600" title="Leave out" aria-label={`Leave out ${row.service.service_name}`} onClick={() => removeRow(row.key)}><X className="h-4 w-4" /></button>
                </div>
              </section>
            ))}
          </div>
        </div>
        <DialogFooter className="flex-row flex-wrap items-center justify-between gap-2 border-t px-4 py-3 sm:justify-between">
          <div className="min-w-0">
            <p className="text-lg font-bold tabular-nums">{formatCurrency(rows.reduce((n, r) => n + lineTotal(r), 0))}</p>
            {unassigned > 0 && <p className="text-xs text-amber-700">{unassigned} without staff: pending</p>}
          </div>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="button" autoFocus onClick={() => add(rows)}>
              <Plus className="mr-1 h-4 w-4" />{rows.length === 1 ? 'Add to cart' : 'Add all to cart'}
              <Kbd className="ml-2 hidden sm:inline-flex border-primary-foreground/30 bg-primary-foreground/10 text-primary-foreground">Enter</Kbd>
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
      <QueueOverrideDialog
        branchId={branchId}
        open={!!asking}
        onOpenChange={(o) => !o && setAsking(null)}
        suggestedName={askingRow?.suggested?.full_name}
        chosenName={asking && nameOf(asking.employeeId)}
        onConfirm={({ reason_id, note }) => {
          const { key, slot, employeeId } = asking
          setAsking(null)
          setRow(key, (r) => ({
            reasons: { ...r.reasons, [employeeId]: { reason_id, note } },
            employeeIds: r.employeeIds.map((v, i) => (i === slot ? employeeId : v)),
          }))
        }}
      />
    </Dialog>
  )
}

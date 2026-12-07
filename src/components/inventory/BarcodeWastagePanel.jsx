import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { barcodeWastageService } from '@/services/barcodeWastage.service'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { SelectField } from '@/components/ui/select-field'
import { SearchableSelect } from '@/components/ui/searchable-select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Plus, Loader2 } from 'lucide-react'
import { formatDate } from '@/lib/utils'

const PAGE_SIZES = [10, 25, 30]
const EMPTY = { product_id: '', wasted_numbers: '' }

/** Printed barcodes that got wasted, and the form to record them. */
export default function BarcodeWastagePanel({ products }) {
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [form, setForm] = useState(null) // null = form closed
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setProblem('') }

  const { data, isLoading, isError } = useQuery({
    queryKey: ['barcode-wastage', page, pageSize],
    queryFn: () => barcodeWastageService.getWastage({ page, limit: pageSize }),
    placeholderData: (prev) => prev,
  })
  const rows = data?.data?.rows || []
  const total = data?.data?.total || 0
  const pages = Math.max(1, Math.ceil(total / pageSize))

  // What is left of the picked product's barcodes, shown as soon as it is picked.
  const productId = form?.product_id
  const { data: countData } = useQuery({
    queryKey: ['barcode-generated', productId],
    queryFn: () => barcodeWastageService.getGenerated(productId),
    enabled: !!productId,
    staleTime: 0,
  })
  const counts = productId ? countData?.data : undefined
  const [problem, setProblem] = useState('') // why the entry was refused

  const save = useMutation({
    mutationFn: () => barcodeWastageService.addWastage(form),
    onSuccess: (res) => {
      toast.success(`Wastage saved: ${res.data.wasted_count} barcode(s)`)
      setForm(null)
      setPage(1)
      queryClient.invalidateQueries({ queryKey: ['barcode-wastage'] })
      queryClient.invalidateQueries({ queryKey: ['barcode-generated'] })
    },
    onError: (e) => setProblem(e.response?.data?.error?.message || 'Could not save the wastage'),
  })

  const complete = form && counts?.available > 0 && form.wasted_numbers.trim()

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            Wastage
            <Badge variant="secondary">{total} {total === 1 ? 'record' : 'records'}</Badge>
          </CardTitle>
          <Button size="sm" onClick={() => { setForm(EMPTY); setProblem('') }}><Plus className="mr-1 h-4 w-4" />Add wastage</Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
          : isError ? <p className="py-12 text-center text-red-500">Could not load the wastage records.</p> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-right">Left before</TableHead>
                  <TableHead>Wasted numbers</TableHead>
                  <TableHead className="text-right">Wasted</TableHead>
                  <TableHead>Added by</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 && <TableRow><TableCell colSpan={6} className="py-12 text-center text-gray-500">No wastage recorded yet</TableCell></TableRow>}
                {rows.map((r) => (
                  <TableRow key={r.id} className="align-top">
                    <TableCell className="whitespace-nowrap">{formatDate(r.created_at)}</TableCell>
                    <TableCell className="font-medium">{r.product_name || '—'}</TableCell>
                    <TableCell className="text-right">{r.printed_count}</TableCell>
                    <TableCell className="max-w-md break-words font-mono text-sm">{r.wasted_numbers}</TableCell>
                    <TableCell className="text-right font-medium">{r.wasted_count}</TableCell>
                    <TableCell className="text-sm text-gray-500">{r.added_by || '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t p-3 text-sm">
          <div className="flex items-center gap-2 text-gray-500">
            <span>Records per page</span>
            <SelectField className="h-8 w-20 rounded-md border bg-white px-2 text-xs" aria-label="Records per page" value={String(pageSize)} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1) }}>
              {PAGE_SIZES.map((n) => <option key={n} value={String(n)}>{n}</option>)}
            </SelectField>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-gray-500">Page {page} of {pages}</span>
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      </CardContent>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader><DialogTitle>Add wastage</DialogTitle></DialogHeader>
          {form && (
            <div className="space-y-4 py-1">
              <div className="space-y-1.5">
                <Label>Product</Label>
                <SearchableSelect
                  options={products.map((p) => ({ value: p.product_id, label: p.product_name }))}
                  value={form.product_id}
                  onChange={(v) => set('product_id', v)}
                  placeholder="Select product"
                />
                {counts && (
                  <p className="text-sm text-gray-700">
                    {counts.generated
                      ? <>Generated: <span className="font-semibold">{counts.generated}</span> · Wasted: <span className="font-semibold">{counts.wasted}</span> · Taken in use: <span className="font-semibold">{counts.in_use}</span></>
                      : 'No barcodes have been generated for this product yet.'}
                  </p>
                )}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wastage-printed">Barcodes left for this product</Label>
                <Input id="wastage-printed" readOnly className="h-10 bg-gray-50" value={counts ? counts.available : ''} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="wastage-numbers">Wasted barcode numbers</Label>
                <Input id="wastage-numbers" className="h-10 font-mono" placeholder="e.g. 5, 10-12" value={form.wasted_numbers} onChange={(e) => set('wasted_numbers', e.target.value)} />
                {problem
                  ? <p role="alert" className="text-sm text-red-600">{problem}</p>
                  : <p className="text-xs text-muted-foreground">Separate with commas. 10-12 means 10, 11 and 12.</p>}
              </div>
            </div>
          )}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button variant="outline" onClick={() => setForm(null)}>Cancel</Button>
            <Button onClick={() => save.mutate()} disabled={!complete || save.isPending}>{save.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}

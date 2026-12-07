import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { googleReviewService } from '@/services/googleReview.service'
import { branchService } from '@/services/branch.service'
import { useSelector } from 'react-redux'
import { isSuperRole } from '@/lib/permissions'
import Can from '@/components/auth/Can'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectField } from '@/components/ui/select-field'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Plus, Star, Loader2 } from 'lucide-react'
import { formatDate } from '@/lib/utils'

const PAGE_SIZES = [10, 25, 30]
const NO_FILTERS = { from: '', to: '', asked_by: '' }
const FILTER_FIELD = 'h-8 w-full rounded-md border bg-white px-2 text-xs'
const OTHER = 'other'
const FIELD = 'h-10 w-full rounded-md border bg-white px-3 text-sm'
const today = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })

/** Five stars filled up to the rating, so 4.5 shows four and a half. */
function Stars({ value }) {
  return (
    <div className="flex items-center gap-0.5" role="img" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className="relative inline-block h-4 w-4">
          <Star className="h-4 w-4 text-gray-300" />
          <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${Math.min(Math.max(value - n + 1, 0), 1) * 100}%` }}>
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
          </span>
        </span>
      ))}
    </div>
  )
}

const validRating = (v) => /^[1-5](\.\d)?$/.test(v) && Number(v) <= 5

/** The Google reviews staff got from customers, and the form to record a new one. */
export default function GoogleReviewsPanel() {
  const queryClient = useQueryClient()
  const { user } = useSelector((state) => state.auth)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [form, setForm] = useState(null) // null = form closed
  const [filters, setFilters] = useState(NO_FILTERS)
  const setFilter = (k, v) => { setFilters((f) => ({ ...f, [k]: v })); setPage(1) }
  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v))
  const filtering = Object.keys(params).length > 0

  const { data, isLoading, isError } = useQuery({
    queryKey: ['google-reviews', page, pageSize, params],
    queryFn: () => googleReviewService.getReviews({ ...params, page, limit: pageSize }),
    placeholderData: (prev) => prev,
  })
  const rows = data?.data?.rows || []
  const total = data?.data?.total || 0
  const names = data?.data?.names || []
  const pages = Math.max(1, Math.ceil(total / pageSize))

  const { data: branchesData } = useQuery({ queryKey: ['branches'], queryFn: () => branchService.getBranches() })
  // Owners pick any branch; everyone else records for their own.
  const branches = (branchesData?.data || []).filter((b) => isSuperRole(user?.role) || b.branch_id === user?.branchId)

  const { data: employeesData } = useQuery({
    queryKey: ['branch-employees', form?.branch_id],
    queryFn: () => branchService.getBranchEmployees(form.branch_id),
    enabled: !!form?.branch_id,
  })
  const employees = employeesData?.data || []

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v, ...(k === 'branch_id' ? { asked_by: '' } : {}) }))
  const openForm = () => setForm({
    branch_id: user?.branchId || branches[0]?.branch_id || '',
    asked_by: '', other_name: '', customer_name: '', stars: '', description: '', review_date: today(),
  })

  const save = useMutation({
    mutationFn: () => {
      const { asked_by, other_name, ...rest } = form
      return googleReviewService.createReview({
        ...rest,
        ...(asked_by === OTHER ? { asked_by_name: other_name } : { asked_by_id: asked_by }),
      })
    },
    onSuccess: () => {
      toast.success('Review saved')
      setForm(null)
      setPage(1)
      queryClient.invalidateQueries({ queryKey: ['google-reviews'] })
    },
    onError: (e) => toast.error(e.response?.data?.error?.message || 'Could not save the review'),
  })

  const complete = form && form.branch_id && form.customer_name.trim() && validRating(form.stars) && form.review_date
    && (form.asked_by === OTHER ? form.other_name.trim() : form.asked_by)

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            Google reviews
            <Badge variant="secondary">{total} {total === 1 ? 'record' : 'records'}</Badge>
          </CardTitle>
          <Can permission="customers.create"><Button size="sm" onClick={openForm}><Plus className="mr-1 h-4 w-4" />Add review</Button></Can>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="flex flex-wrap items-end gap-3 border-y bg-gray-50 px-4 py-3">
          <div className="w-40 space-y-1">
            <Label className="text-xs text-gray-600">From</Label>
            <Input type="date" className="h-9 bg-white" max={filters.to || undefined} value={filters.from} onChange={(e) => setFilter('from', e.target.value)} />
          </div>
          <div className="w-40 space-y-1">
            <Label className="text-xs text-gray-600">To</Label>
            <Input type="date" className="h-9 bg-white" min={filters.from || undefined} value={filters.to} onChange={(e) => setFilter('to', e.target.value)} />
          </div>
          <div className="w-48 space-y-1">
            <Label className="text-xs text-gray-600">Employee name</Label>
            <SelectField className={FILTER_FIELD} value={filters.asked_by} onChange={(e) => setFilter('asked_by', e.target.value)}>
              <option value="">Everyone</option>
              {names.map((n) => <option key={n} value={n}>{n}</option>)}
            </SelectField>
          </div>
          {filtering && (
            <Button size="sm" variant="outline" className="h-8 bg-white text-xs" onClick={() => { setFilters(NO_FILTERS); setPage(1) }}>Clear filters</Button>
          )}
        </div>

        {isLoading ? <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
          : isError ? <p className="py-12 text-center text-red-500">Could not load the reviews.</p> : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Rating</TableHead>
                  <TableHead>Review</TableHead>
                  <TableHead>Review asked by</TableHead>
                  <TableHead>Branch</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 && <TableRow><TableCell colSpan={6} className="py-12 text-center text-gray-500">{filtering ? 'No reviews match these filters' : 'No reviews recorded yet'}</TableCell></TableRow>}
                {rows.map((r) => (
                  <TableRow key={r.id} className="align-top">
                    <TableCell className="whitespace-nowrap">{formatDate(r.review_date)}</TableCell>
                    <TableCell className="font-medium">{r.customer_name}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2 whitespace-nowrap"><span className="w-6 font-medium">{r.stars}</span><Stars value={r.stars} /></div>
                    </TableCell>
                    <TableCell className="max-w-md whitespace-pre-line break-words text-sm text-gray-700">{r.description || '—'}</TableCell>
                    <TableCell>{r.asked_by_name}</TableCell>
                    <TableCell className="text-sm text-gray-500">{r.branch || '—'}</TableCell>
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
            <span className="text-gray-500">Page {page} of {pages} ({total} reviews)</span>
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</Button>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</Button>
          </div>
        </div>
      </CardContent>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[480px]">
          <DialogHeader><DialogTitle>Add Google review</DialogTitle></DialogHeader>
          {form && (
            <div className="space-y-4 py-1">
              {branches.length > 1 && (
                <div className="space-y-1.5">
                  <Label>Branch</Label>
                  <SelectField className={FIELD} value={form.branch_id} onChange={(e) => set('branch_id', e.target.value)}>
                    {branches.map((b) => <option key={b.branch_id} value={b.branch_id}>{b.branch_name || b.name}</option>)}
                  </SelectField>
                </div>
              )}
              <div className="space-y-1.5">
                <Label>Review asked by</Label>
                <SelectField className={FIELD} value={form.asked_by} onChange={(e) => set('asked_by', e.target.value)}>
                  <option value="">Select employee</option>
                  {employees.map((e) => <option key={e.employee_id} value={e.employee_id}>{e.full_name}</option>)}
                  <option value={OTHER}>Other (type the name)</option>
                </SelectField>
                {form.asked_by === OTHER && (
                  <Input className="h-10" maxLength={100} placeholder="Name of the person" value={form.other_name} onChange={(e) => set('other_name', e.target.value)} />
                )}
              </div>
              <div className="space-y-1.5">
                <Label>Customer name</Label>
                <Input className="h-10" maxLength={100} value={form.customer_name} onChange={(e) => set('customer_name', e.target.value)} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Rating (1 to 5)</Label>
                  <Input type="number" className="h-10" min="1" max="5" step="0.1" placeholder="e.g. 4.5" value={form.stars} onChange={(e) => set('stars', e.target.value)} />
                  {form.stars !== '' && !validRating(form.stars) && <p className="text-xs text-red-600">Enter 1 to 5, such as 4 or 4.5</p>}
                </div>
                <div className="space-y-1.5">
                  <Label>Date</Label>
                  <Input type="date" className="h-10" max={today()} value={form.review_date} onChange={(e) => set('review_date', e.target.value)} />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Review description</Label>
                <textarea className="min-h-[96px] w-full rounded-md border bg-white px-3 py-2 text-sm" maxLength={4000} placeholder="What the customer wrote" value={form.description} onChange={(e) => set('description', e.target.value)} />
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

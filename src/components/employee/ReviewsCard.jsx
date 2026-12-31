import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Loader2, Star } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectField } from '@/components/ui/select-field'
import SectionCard from './SectionCard'
import { apiError, shortDate } from './format'
import { myScreenService } from '@/services/myScreen.service'

const empty = { customer_name: '', stars: '5', description: '' }

/** Google reviews recorded under the employee's name, and adding one a customer gave. */
export default function ReviewsCard() {
  const queryClient = useQueryClient()
  const [form, setForm] = useState(empty)
  const { data } = useQuery({ queryKey: ['my-reviews'], queryFn: myScreenService.getReviews })
  const add = useMutation({
    mutationFn: myScreenService.addReview,
    onSuccess: () => { toast.success('Review added'); setForm(empty); queryClient.invalidateQueries({ queryKey: ['my-reviews'] }) },
    onError: (err) => toast.error(apiError(err, 'Could not save')),
  })
  const submit = (e) => {
    e.preventDefault()
    if (!form.customer_name.trim()) return toast.error('Enter the customer name')
    add.mutate({ customer_name: form.customer_name.trim(), stars: Number(form.stars), description: form.description.trim() || null })
  }
  const rows = data?.data || []
  const average = rows.length ? (rows.reduce((n, r) => n + r.stars, 0) / rows.length).toFixed(1) : null
  return (
    <SectionCard icon={Star} title="My Google reviews" subtitle={average ? `${average} ★ from ${rows.length} review(s)` : 'Reviews customers gave for you'}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="rev-name">Customer name</Label>
            <Input id="rev-name" maxLength={100} value={form.customer_name} onChange={(e) => setForm((f) => ({ ...f, customer_name: e.target.value }))} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rev-stars">Stars</Label>
            <SelectField id="rev-stars" className="h-9 w-24 rounded-md border px-3 text-sm" value={form.stars} onChange={(e) => setForm((f) => ({ ...f, stars: e.target.value }))}>
              {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} ★</option>)}
            </SelectField>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rev-text">What they wrote (optional)</Label>
          <Input id="rev-text" value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
        </div>
        <Button type="submit" disabled={add.isPending}>{add.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Add review</Button>
      </form>
      {rows.length > 0 && (
        <ul className="mt-4 divide-y border-t">
          {rows.map((r) => (
            <li key={r.id} className="py-2.5">
              <p className="text-sm font-semibold">{r.customer_name} <span className="text-amber-500">{r.stars} ★</span></p>
              <p className="text-xs text-muted-foreground">{shortDate(r.review_date)}{r.description ? ` · ${r.description}` : ''}</p>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  )
}

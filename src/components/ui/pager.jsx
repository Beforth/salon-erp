import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'

/**
 * Client-side paging for long in-memory lists. Resets to page 1 when the list changes.
 * Pass `param` (e.g. 'page') to keep the page in the URL so it survives a reload and can be shared.
 */
export function usePaged(items, pageSize = 25, param = null) {
  const [localPage, setLocalPage] = useState(1)
  const [params, setParams] = useSearchParams()
  const page = param ? Math.max(1, parseInt(params.get(param), 10) || 1) : localPage
  const setPage = (n) => {
    if (!param) return setLocalPage(n)
    setParams((p) => {
      const next = new URLSearchParams(p)
      if (n <= 1) next.delete(param); else next.set(param, String(n))
      return next
    }, { replace: true })
  }
  const total = items.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  // Back to page 1 when the list really changes (a search); the first load (0 -> N rows) keeps the page from the URL.
  const prevTotal = useRef(total)
  useEffect(() => {
    if (prevTotal.current > 0 && prevTotal.current !== total) setPage(1)
    prevTotal.current = total
  }, [total, pageSize]) // eslint-disable-line react-hooks/exhaustive-deps
  const current = total === 0 ? 1 : Math.min(page, totalPages)
  const start = (current - 1) * pageSize
  return { pageItems: items.slice(start, start + pageSize), page: current, setPage, totalPages, total, start, pageSize }
}

/** Prev/next bar; renders nothing when everything fits on one page. `keys` shows the arrow-key hints on the buttons. */
export function Pager({ page, totalPages, total, start, pageSize, setPage, className = '', keys = false }) {
  if (totalPages <= 1) return null
  const from = start + 1
  const to = Math.min(start + pageSize, total)
  return (
    <div className={`flex items-center justify-between gap-2 pt-2 text-sm ${className}`}>
      <span className="tabular-nums text-muted-foreground">{from}–{to} of {total}</span>
      <div className="flex items-center gap-2">
        <Button type="button" variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Previous page">
          <ChevronLeft className="h-4 w-4" />{keys && <Kbd className="ml-1">←</Kbd>}
        </Button>
        <span className="tabular-nums text-muted-foreground">Page {page} of {totalPages}</span>
        <Button type="button" variant="outline" size="sm" disabled={page >= totalPages} onClick={() => setPage(page + 1)} aria-label="Next page">
          {keys && <Kbd className="mr-1">→</Kbd>}<ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

/** Drop-in for `{items.map(render)}` inside a <tbody>: renders one page of rows plus a pager row. */
export function PagedBody({ items, children, colSpan = 99, pageSize = 25 }) {
  const paged = usePaged(items || [], pageSize)
  return (
    <>
      {paged.pageItems.map((item, i) => children(item, paged.start + i))}
      {paged.totalPages > 1 && (
        <tr>
          <td colSpan={colSpan} className="px-3 pb-2"><Pager {...paged} /></td>
        </tr>
      )}
    </>
  )
}

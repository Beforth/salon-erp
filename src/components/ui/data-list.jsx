import { useRef } from 'react'
import { Loader2, Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Kbd } from '@/components/ui/kbd'
import { Pager } from '@/components/ui/pager'
import { KeyLegend } from '@/components/ui/key-legend'
import { useListKeyboard } from '@/hooks/useListKeyboard'

const th = 'px-3 text-left text-[11px] font-semibold uppercase tracking-wide text-muted-foreground'
const td = 'max-w-[260px] truncate px-3'

/**
 * The one listing layout (copied from the Billing list): compact header, optional tabs, one search/filter bar,
 * a table that fits the screen with a sticky header, a pager that is always in view, and a keyboard legend.
 * Keys: / search, up/down or j/k move, Enter open, left/right pages, plus the page's own letters.
 *
 * Page responsibilities: call `useFitRows()` and pass it as `fit`; fetch `fit.pageSize` rows (wait while it is null),
 * or page an in-memory list with `usePaged(items, fit.pageSize ?? 20)`.
 *
 * columns: [{ header, cell: (row, i) => node, className?: 'text-right', wrap?: true, actions?: true }]
 *   `actions: true` marks the column holding buttons: clicking there does not open the row.
 * keys:    onOpen(row) for Enter/click, actions { e: { run(row), label, when? } }, global { a: { run, label } }.
 *          Pass only what the user may do; do not use / n g ? [ (global shortcuts).
 */
export function DataList({
  fit, title, subtitle, headerActions, tabs, summary,
  search, filters, plainFilters = false, columns, rows, rowKey, rowClassName,
  isLoading, isFetching, error, errorText = 'Could not load. Try again.',
  emptyTitle = 'Nothing here yet', emptyHint, filtered, onClearFilters,
  paging, onOpen, actions = {}, global = {}, legendExtra = [], noun = 'items', children,
}) {
  const searchRef = useRef(null)
  const { frameRef, bodyRef, frameStyle, pageSize } = fit
  const { page, totalPages, total, setPage } = paging
  const { listRef, rowProps } = useListKeyboard({
    rows, page, totalPages, setPage, searchRef, onOpen,
    actions: Object.fromEntries(Object.entries(actions).map(([k, a]) => [k, a])),
    global: Object.fromEntries(Object.entries(global).map(([k, a]) => [k, a.run])),
  })
  const waiting = isLoading || pageSize == null

  const legend = [
    ['/', 'search'], [['↑', '↓'], 'move'],
    ...(onOpen ? [['Enter', 'open']] : []),
    ...Object.entries(actions).filter(([, a]) => a.label).map(([k, a]) => [k === ' ' ? 'Space' : k, a.label]),
    ...Object.entries(global).filter(([, a]) => a.label).map(([k, a]) => [k, a.label]),
    [['←', '→'], 'pages'], ...legendExtra,
  ]

  return (
    <div ref={frameRef} style={frameStyle} className="flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
          <p className="text-sm text-gray-500">{subtitle} Press <Kbd>?</Kbd> for shortcuts.</p>
        </div>
        {headerActions && <div className="flex flex-wrap items-center gap-2">{headerActions}</div>}
      </div>

      {(tabs || summary) && (
        <div className="flex flex-wrap items-end justify-between gap-3">
          {tabs}
          {summary}
        </div>
      )}

      {(search || filters) && (
        <div className={`flex flex-wrap items-center gap-2 ${filters && !plainFilters ? 'rounded-xl border bg-card p-3' : ''}`}>
          {search && (
            <div className={`relative min-w-[220px] ${plainFilters ? 'w-full max-w-sm' : 'flex-1'}`}>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchRef}
                value={search.value}
                onChange={(e) => search.onChange(e.target.value)}
                placeholder={search.placeholder || 'Search...'}
                aria-label={search.placeholder || 'Search'}
                className={`pl-10 pr-10 ${plainFilters ? 'h-9' : ''}`}
              />
              {search.value ? (
                <button type="button" aria-label="Clear search" onClick={() => search.onChange('')} className="absolute right-2 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded text-muted-foreground hover:bg-muted">
                  <X className="h-4 w-4" />
                </button>
              ) : (
                <Kbd className="absolute right-2 top-1/2 -translate-y-1/2">/</Kbd>
              )}
            </div>
          )}
          {filters}
        </div>
      )}

      <div ref={listRef} tabIndex={-1} className="flex min-h-0 flex-1 flex-col rounded-xl border bg-card outline-none" aria-label={title}>
        <div ref={bodyRef} className={`min-h-0 flex-1 overflow-auto ${isFetching && !waiting ? 'opacity-70 transition-opacity' : ''}`}>
          {waiting ? (
            <div className="grid place-items-center py-16"><Loader2 className="h-7 w-7 animate-spin text-muted-foreground" /></div>
          ) : error ? (
            <div className="py-16 text-center text-rose-600">{errorText}</div>
          ) : rows.length === 0 ? (
            <div className="py-16 text-center">
              <p className="font-medium">{filtered ? `No ${noun} match` : emptyTitle}</p>
              {(filtered ? 'Try a different search or clear the filters.' : emptyHint) && (
                <p className="mt-1 text-sm text-muted-foreground">{filtered ? 'Try a different search or clear the filters.' : emptyHint}</p>
              )}
              {filtered && onClearFilters && <Button variant="outline" size="sm" className="mt-3" onClick={onClearFilters}>Clear</Button>}
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-muted/90 backdrop-blur">
                <tr className="h-9">
                  {columns.map((c, i) => <th key={i} className={`${th} ${c.className || ''}`}>{c.header}</th>)}
                </tr>
              </thead>
              <tbody>
                {rows.map((row, i) => (
                  <tr key={rowKey(row)} {...rowProps(i, rowClassName?.(row) || '')} onClick={onOpen ? () => onOpen(row) : undefined}>
                    {columns.map((c, j) => (
                      <td
                        key={j}
                        className={`${c.wrap ? 'px-3' : td} ${c.className || ''}`}
                        onClick={c.actions ? (e) => e.stopPropagation() : undefined}
                      >
                        {c.cell(row, i)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {/* Always rendered, so the room left for rows does not change when a pager appears */}
        <div className="flex h-11 shrink-0 items-center border-t px-3">
          {totalPages > 1 ? (
            <Pager page={page} totalPages={totalPages} total={total} start={(page - 1) * (pageSize || 1)} pageSize={pageSize || 1} setPage={setPage} className="w-full pt-0" keys />
          ) : (
            <span className="text-sm tabular-nums text-muted-foreground">{total ?? rows.length} {noun}</span>
          )}
        </div>
      </div>

      <KeyLegend items={legend} />
      {children}
    </div>
  )
}

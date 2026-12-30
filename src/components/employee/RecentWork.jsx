import { useInfiniteQuery } from '@tanstack/react-query'
import { ChevronDown, Loader2, Scissors } from 'lucide-react'
import SectionCard from './SectionCard'
import { useEmployeeScreen } from '@/hooks/useEmployeeScreen'
import { userService } from '@/services/user.service'

const PAGE = 10

// Bill dates are shop wall-clock time stored as UTC, so format them in UTC.
const when = (date) => new Date(date).toLocaleString('en-IN', {
  timeZone: 'UTC', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
})

/** Services the employee completed within the days the admin allows. */
export default function RecentWork({ className }) {
  const screen = useEmployeeScreen()
  const enabled = !!screen?.show_work_history
  const { data, isLoading, isError, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['my-services', screen?.work_days, screen?.show_customer_name],
    queryFn: ({ pageParam }) => userService.getMyServices({ limit: PAGE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.pagination?.has_more ? last.pagination.offset + PAGE : undefined),
    enabled,
  })
  if (!enabled) return null

  const services = data?.pages.flatMap((p) => p.data) || []
  const total = data?.pages[0]?.pagination?.total || 0

  return (
    <SectionCard
      className={className}
      icon={Scissors}
      title="My work"
      subtitle={`Completed in the last ${screen.work_days} day(s)`}
      aside={total > 0 && <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-primary">{total}</span>}
    >
      {isLoading ? (
        <div className="flex justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
      ) : isError ? (
        <p className="py-6 text-center text-sm text-destructive">Could not load your work.</p>
      ) : services.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No completed services in this period.</p>
      ) : (
        <>
          <ul className="max-h-96 divide-y overflow-y-auto">
            {services.map((svc, i) => (
              <li key={i} className="flex items-center justify-between gap-3 py-2.5 first:pt-0">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{svc.item_name}</p>
                  {svc.customer_name && <p className="truncate text-xs text-muted-foreground">{svc.customer_name}</p>}
                </div>
                <span className="shrink-0 whitespace-nowrap text-xs font-medium text-muted-foreground">{when(svc.date)}</span>
              </li>
            ))}
          </ul>
          {hasNextPage && (
            <button
              type="button"
              onClick={() => fetchNextPage()}
              disabled={isFetchingNextPage}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed py-2.5 text-sm font-semibold text-muted-foreground hover:bg-accent hover:text-primary disabled:opacity-50"
            >
              {isFetchingNextPage ? <Loader2 className="h-4 w-4 animate-spin" /> : <ChevronDown className="h-4 w-4" />}
              Load more
            </button>
          )}
        </>
      )}
    </SectionCard>
  )
}

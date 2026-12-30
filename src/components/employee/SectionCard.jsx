import { cn } from '@/lib/utils'

/** One block on the employee screens: icon, title, optional figure on the right. */
export default function SectionCard({ icon: Icon, title, subtitle, aside, className, children }) {
  return (
    <section className={cn('flex flex-col rounded-2xl border bg-card p-4 shadow-sm sm:p-5', className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-accent text-primary">
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-foreground">{title}</h2>
            {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

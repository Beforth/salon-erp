import { Ticket, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

const STATUS = {
  open: { label: 'Waiting', cls: 'bg-amber-100 text-amber-800' },
  consumed: { label: 'Billed', cls: 'bg-green-100 text-green-800' },
  cancelled: { label: 'Cancelled', cls: 'bg-gray-100 text-gray-600' },
  expired: { label: 'Expired', cls: 'bg-gray-100 text-gray-600' },
}

/**
 * The token a bill uses, and everyone who came with it. Waiting members can be loaded into the bill;
 * billed ones link to their bill. Shows just the token when it has no group.
 */
export default function TokenFamily({ token, onLoad, onOpenBill, loadingId, className }) {
  if (!token) return null
  const group = token.group
  return (
    <div className={cn('rounded-lg border bg-card px-3 py-2', className)}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Ticket className="h-4 w-4 text-primary" />
        <span className="font-semibold text-primary">{token.token_number}</span>
        {token.category && (
          <span className="rounded px-1.5 py-0.5 text-[11px] font-medium text-white" style={{ background: token.category.color_code || '#64748b' }}>
            {token.category.name}
          </span>
        )}
        <span className="text-muted-foreground">{token.customer_name_snap}</span>
        {group && (
          <span className="ml-auto text-xs text-muted-foreground">
            Came together · {group.size} people ·{' '}
            <b className={group.pending ? 'text-amber-700' : 'text-green-700'}>{group.pending ? `${group.pending} still waiting` : 'all billed'}</b>
          </span>
        )}
      </div>

      {group && (
        <ul className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {group.members.map((m) => {
            const st = STATUS[m.status] || STATUS.open
            return (
              <li key={m.id} className={cn('flex items-center gap-2 rounded-md border px-2 py-1 text-xs', m.is_self && 'border-primary bg-primary/5')}>
                <span className="font-semibold">{m.token_number}</span>
                <span className="min-w-0 flex-1 truncate">
                  {m.customer_name}
                  {m.category && <span className="ml-1 text-muted-foreground">· {m.category.name}</span>}
                </span>
                {m.is_self ? (
                  <span className="rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">This bill</span>
                ) : m.status === 'open' && onLoad ? (
                  <button type="button" onClick={() => onLoad(m)} disabled={loadingId === m.id} className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 hover:bg-amber-200">
                    {loadingId === m.id ? <Loader2 className="h-3 w-3 animate-spin" /> : 'Waiting · load'}
                  </button>
                ) : m.status === 'consumed' && m.bill && onOpenBill ? (
                  <button type="button" onClick={() => onOpenBill(m.bill.id)} className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', st.cls)}>
                    Billed · {m.bill.bill_number}
                  </button>
                ) : (
                  <span className={cn('rounded px-1.5 py-0.5 text-[10px] font-medium', st.cls)}>{st.label}</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

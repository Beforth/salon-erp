import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { cn } from '@/lib/utils'

export const HIDDEN_AMOUNT = '₹ ••••'

/** Amounts start hidden on every visit; the eye button shows them until the page is left. */
export function useAmountsShown() {
  return useState(false)
}

/** Show the value when amounts are shown, dots otherwise. */
export const maskAmount = (shown, value) => (shown ? value : HIDDEN_AMOUNT)

/** Eye button that shows or hides the amounts on a screen. */
export function AmountToggle({ shown, onToggle, className, label = 'amounts' }) {
  const Icon = shown ? EyeOff : Eye
  return (
    <button
      type="button"
      onClick={() => onToggle(!shown)}
      aria-pressed={shown}
      title={shown ? `Hide ${label}` : `Show ${label}`}
      className={cn(
        'inline-flex h-8 items-center gap-1.5 rounded-full border bg-background px-3 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className
      )}
    >
      <Icon className="h-4 w-4" />
      {shown ? `Hide ${label}` : `Show ${label}`}
    </button>
  )
}

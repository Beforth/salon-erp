import { useLayoutEffect, useRef } from 'react'
import { Input } from '@/components/ui/input'
import { maskTypedPhone, applyTyping } from '@/lib/phoneMask'

/**
 * A text box that hides a phone number while it is typed (when `hide` is set).
 * `value` / `onValueChange` always carry what was really typed; names are shown as they are.
 */
export function PhoneSafeInput({ hide, value, onValueChange, ...props }) {
  const ref = useRef(null)
  const caret = useRef(null)
  const shown = hide ? maskTypedPhone(value) : value

  // Replacing the typed digit with a star would otherwise move the cursor to the end.
  useLayoutEffect(() => {
    if (caret.current == null) return
    ref.current?.setSelectionRange(caret.current, caret.current)
    caret.current = null
  })

  return (
    <Input
      {...props}
      ref={ref}
      autoComplete="off"
      value={shown}
      onChange={(e) => {
        const at = e.target.selectionStart
        if (hide) caret.current = at
        onValueChange(hide ? applyTyping(value, shown, e.target.value, at) : e.target.value)
      }}
    />
  )
}

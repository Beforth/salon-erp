import { useEffect, useRef } from 'react'
import { toast } from 'sonner'

const isDelete = (e) => e.key === 'Delete' || e.key === 'Backspace'

/**
 * Delete takes off what was added last; Delete held while a code is typed takes off that service.
 * Only the list being made is changed (a bill or a token), never the service itself.
 * `codeOf(item)` gives a service's code (undefined for anything else).
 */
export function useDeleteToRemove({ enabled, searchRef, items, codeOf, onRemove, blocked }) {
  const latest = useRef({})
  latest.current = { items, codeOf, onRemove, blocked }

  useEffect(() => {
    if (!enabled) return undefined
    let held = null // digits typed while Delete is down
    const down = (e) => {
      if (isDelete(e)) {
        if (latest.current.blocked?.()) return
        // Anywhere text is being edited, the key keeps its usual job.
        const field = e.target.closest?.('input, textarea, select, [contenteditable="true"]')
        if (field && !(field === searchRef.current && !field.value)) return
        e.preventDefault()
        if (held === null) held = ''
      } else if (held !== null && /^\d$/.test(e.key)) {
        e.preventDefault()
        e.stopPropagation() // a digit may be a shortcut on the page
        held += e.key
      }
    }
    const up = (e) => {
      if (!isDelete(e) || held === null) return
      const code = held
      held = null
      const { items: list, codeOf: of, onRemove: remove } = latest.current
      const index = code ? list.map((item) => of(item) === Number(code)).lastIndexOf(true) : list.length - 1
      if (index >= 0) remove(index)
      else if (code) toast.error(`No service with code ${code} is added`)
    }
    const reset = () => { held = null }
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
      window.removeEventListener('blur', reset)
    }
  }, [enabled, searchRef])
}

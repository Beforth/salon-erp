import { useEffect, useRef, useState } from 'react'

const TYPING = /^(input|textarea|select)$/i
// Same guard as the global command center: another overlay owns the keyboard while it is open.
const OVERLAY = '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"]'

/**
 * Keyboard control for a listing, copied from the Billing list.
 *   up/down or j/k  move the selected row     Home / End  first / last row
 *   left/right or PageUp/PageDown  change page   Enter  open the selected row
 *   any letter in `actions` runs that action on the selected row
 * From the search box: Down or Enter jumps into the list, Esc leaves the box.
 * "/" (focus search), "n", "g", "?" and "[" are global (CommandCenter): do not reuse them as actions.
 *
 * actions: { e: { run(row), when?(row) } } act on the selected row; global: { a: run() } need no row (e.g. add).
 * Pass only what the user is permitted to do.
 */
export function useListKeyboard({ rows, page, totalPages, setPage, onOpen, actions = {}, global = {}, searchRef, enabled = true }) {
  const [sel, setSel] = useState(0)
  const listRef = useRef(null)
  const latest = useRef({})
  latest.current = { rows, page, totalPages, setPage, onOpen, actions, global, sel, enabled }

  useEffect(() => { setSel((i) => Math.min(Math.max(0, i), Math.max(0, rows.length - 1))) }, [rows.length])
  useEffect(() => { setSel(0) }, [page])
  useEffect(() => {
    listRef.current?.querySelector(`[data-row="${sel}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [sel])

  useEffect(() => {
    const onKey = (e) => {
      const h = latest.current
      if (!h.enabled || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
      if (document.querySelector(OVERLAY)) return
      const t = e.target
      const k = e.key
      if (TYPING.test(t.tagName) || t.isContentEditable) {
        if (searchRef?.current && t === searchRef.current) {
          if (k === 'Escape') t.blur()
          else if (k === 'ArrowDown' || k === 'Enter') { e.preventDefault(); t.blur(); listRef.current?.focus() }
        }
        return
      }
      // A focused button, link or tab owns Enter and Space; tab lists and sliders own the arrows.
      if ((k === 'Enter' || k === ' ') && t.closest?.('button, a, [role="tab"], [role="menuitem"]')) return
      if (k.startsWith('Arrow') && t.closest?.('[role="tablist"], [role="radiogroup"], [role="slider"]')) return

      const row = h.rows[h.sel]
      const stop = () => { e.preventDefault(); e.stopPropagation() }
      if (k === 'j' || k === 'ArrowDown') { stop(); setSel((i) => Math.min(h.rows.length - 1, i + 1)) }
      else if (k === 'k' || k === 'ArrowUp') { stop(); setSel((i) => Math.max(0, i - 1)) }
      else if (k === 'Home') { stop(); setSel(0) }
      else if (k === 'End') { stop(); setSel(Math.max(0, h.rows.length - 1)) }
      else if (k === 'ArrowRight' || k === 'PageDown') { if (h.page < h.totalPages) { stop(); h.setPage(h.page + 1) } }
      else if (k === 'ArrowLeft' || k === 'PageUp') { if (h.page > 1) { stop(); h.setPage(h.page - 1) } }
      else if (k === 'Enter' && row && h.onOpen) { stop(); h.onOpen(row) }
      else if (h.global[k]) { stop(); h.global[k]() }
      else if (row && h.actions[k]) {
        const a = h.actions[k]
        if (!a.when || a.when(row)) { stop(); a.run(row) }
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [searchRef])

  /** Props for a table row: marks the selected row and lets a click select it. */
  const rowProps = (i, extraClass = '') => ({
    'data-row': i,
    'aria-selected': i === sel,
    onMouseDown: () => setSel(i),
    className: `h-11 cursor-pointer border-t transition-colors ${i === sel ? 'bg-primary/5 shadow-[inset_3px_0_0_hsl(var(--primary))]' : 'hover:bg-muted/40'} ${extraClass}`,
  })

  return { sel, setSel, listRef, rowProps }
}

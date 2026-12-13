import { useCallback, useEffect, useRef, useState } from 'react'

export const ROW_HEIGHT = 44 // fixed row height (h-11) so the row count is simple arithmetic
const MIN_ROWS = 6
const MAX_ROWS = 50
const FALLBACK_ROWS = 20 // phones and the moment before the first measurement
const DESKTOP = 768 // matches Tailwind md

/**
 * Makes a listing fit the screen. Put `frameRef` on the page frame and `bodyRef` on the scrolling table area.
 * The frame is stretched from its own top edge to the bottom of the window; `pageSize` is how many fixed-height
 * rows fit in the body. Below md the frame is natural height and the page size is a fixed 20 (cards or a short table).
 * `pageSize` is null until measured, so a query can wait for it and run once.
 */
export function useFitRows({ rowHeight = ROW_HEIGHT, headHeight = 36, bottomGap = 20 } = {}) {
  const frameRef = useRef(null)
  const bodyRef = useRef(null)
  const [frameStyle, setFrameStyle] = useState(undefined)
  const [pageSize, setPageSize] = useState(null)

  const measure = useCallback(() => {
    const frame = frameRef.current
    if (!frame) return
    if (window.innerWidth < DESKTOP) { setFrameStyle(undefined); setPageSize(FALLBACK_ROWS); return }
    const top = frame.getBoundingClientRect().top
    const height = Math.max(240, Math.floor(window.innerHeight - top - bottomGap))
    setFrameStyle({ height })
    const body = bodyRef.current
    // body height = frame height minus whatever sits above and below it inside the frame
    const above = body ? body.getBoundingClientRect().top - top : 0
    const below = body && frame ? frame.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom : 0
    const room = body ? height - above - Math.max(0, below) - headHeight : height - headHeight - 120
    const next = Math.min(MAX_ROWS, Math.max(MIN_ROWS, Math.floor(room / rowHeight)))
    setPageSize((p) => (p === next ? p : next))
  }, [rowHeight, headHeight, bottomGap])

  useEffect(() => {
    let timer
    const later = () => { clearTimeout(timer); timer = setTimeout(measure, 120) }
    measure()
    const settle = setTimeout(measure, 350) // the page fade-in moves the frame a few pixels at first
    window.addEventListener('resize', later)
    const ro = new ResizeObserver(later) // the license banner or header changing height shifts the frame
    ro.observe(document.body)
    if (bodyRef.current) ro.observe(bodyRef.current) // the filter panel opening or closing resizes the table area
    return () => { clearTimeout(timer); clearTimeout(settle); window.removeEventListener('resize', later); ro.disconnect() }
  }, [measure])

  return { frameRef, bodyRef, frameStyle, pageSize }
}

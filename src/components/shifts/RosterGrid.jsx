import { memo, useCallback, useMemo, useRef, useState } from 'react'
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Copy, Download, Info, Loader2, Pencil, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { shiftService } from '@/services/shift.service'
import { userService } from '@/services/user.service'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { SelectField } from '@/components/ui/select-field'
import { Kbd } from '@/components/ui/kbd'
import ShiftQuickDialog from '@/components/shifts/ShiftQuickDialog'
import EmployeeOverviewDialog from '@/components/shifts/EmployeeOverviewDialog'
import { cn } from '@/lib/utils'
import { useUrlState } from '@/hooks/useUrlState'
import {
  addDays, buildRange, clamp, fromDateStr, inRect, monthsOf, pasteCells, patternCells, patternCellsDown, readMatrix, rect, toDateStr, weekStart,
} from '@/lib/roster'

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const employeeId = (u) => u.user_id || u.id

// Shortcuts: the essentials show in one line; "All shortcuts" opens the full list, grouped.
const ESSENTIAL_KEYS = [
  [['←', '↑', '↓', '→'], 'move'],
  [['Shift', '+arrows'], 'select'],
  [['1', '–', '9'], 'pick shift'],
  [['Del'], 'clear'],
  [['Esc'], 'shift off'],
]
const KEY_GROUPS = [
  ['Move', [
    [['←', '↑', '↓', '→'], 'one cell'],
    [['Alt', '+arrows'], 'one cell'],
    [['Ctrl', '+arrows'], 'jump to the end'],
    [['PgUp', 'PgDn'], 'previous / next period'],
    [['t'], 'today'],
  ]],
  ['Select', [
    [['Shift', '+arrows'], 'select a range'],
    [['Ctrl', 'A'], 'select all'],
    [['Alt', '+click'], 'select only (while a shift is on)'],
  ]],
  ['Assign', [
    [['1', '–', '9'], 'pick a shift, then Normal / Alternate / Custom'],
    [['Enter'], 'confirm in that box'],
    [['Esc'], 'turn the shift off'],
    [['f'], 'fill right'],
    [['d'], 'fill down'],
  ]],
  ['Edit', [
    [['Del'], 'clear'],
    [['Ctrl', 'C'], 'copy'],
    [['Ctrl', 'V'], 'paste'],
  ]],
]


const fmtDay = (d) => fromDateStr(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
const fmtRange = (a, b) => (a === b ? fmtDay(a) : `${fmtDay(a)} – ${fmtDay(b)}`)

/** entries: [{ name, shift, dates[] }] → WhatsApp-ready text, employees with identical days grouped per shift. */
function buildMessage(entries, heading) {
  const groups = new Map()
  for (const { name, shift, dates } of entries) {
    const sorted = [...dates].sort()
    if (!sorted.length || !shift) continue
    const ranges = []
    for (const d of sorted) {
      const last = ranges[ranges.length - 1]
      if (last && addDays(last[1], 1) === d) last[1] = d; else ranges.push([d, d])
    }
    const key = `${shift.id}|${ranges.map((r) => r.join('~')).join(',')}`
    if (!groups.has(key)) groups.set(key, { shift, ranges, names: [] })
    groups.get(key).names.push(name)
  }
  const lines = [heading]
  for (const g of groups.values()) {
    lines.push('', `*${g.shift.name}* (${g.shift.start_time}–${g.shift.end_time})`, `${g.ranges.map((r) => fmtRange(r[0], r[1])).join(', ')}`, g.names.join(', '))
  }
  return groups.size ? lines.join('\n') : ''
}

const copyText = async (text) => {
  try { await navigator.clipboard.writeText(text); toast.success('Message copied — paste it in WhatsApp') } catch { toast.error('Could not copy') }
}

/** One day of one person. Memoised: moving the cursor or a drag re-renders only the cells whose look changed. */
const RosterCell = memo(function RosterCell({ shift, date, today, selected, isCursor, r, c }) {
  return (
    <div
      role="gridcell"
      data-cell={`${r}-${c}`}
      aria-selected={selected}
      className={cn(
        'grid h-8 min-w-[84px] flex-1 scroll-ml-40 scroll-mt-14 cursor-pointer select-none place-items-center border-l px-1 text-center',
        selected && 'bg-primary/10',
        isCursor && 'outline outline-2 -outline-offset-2 outline-primary'
      )}
    >
      {shift ? (
        <div className="w-full truncate rounded px-1.5 py-1 text-[11px] font-medium leading-none text-white" style={{ backgroundColor: shift.color_code }} title={`${shift.name} ${shift.start_time}–${shift.end_time}`}>
          {shift.name}
        </div>
      ) : (
        <span className="text-xs text-muted-foreground/50">{date >= today ? '—' : ''}</span>
      )}
    </div>
  )
})

/** Keyboard-first roster: employees as rows, days as columns, press a number to set a shift. */
export default function RosterGrid({ branchId }) {
  const queryClient = useQueryClient()
  const gridRef = useRef(null)
  const clipboard = useRef(null)
  const today = toDateStr(new Date())
  const [viewParam, setView] = useUrlState('view', 'week')
  const view = viewParam === 'month' ? 'month' : 'week'
  const [anchorParam, setAnchor] = useUrlState('date', weekStart(today))
  const anchor = /^\d{4}-\d{2}-\d{2}$/.test(anchorParam) ? anchorParam : weekStart(today)
  const [cursor, setCursor] = useState({ r: 0, c: 0 })
  const [sel, setSel] = useState({ r: 0, c: 0 }) // other corner of the selection
  const [saving, setSaving] = useState(false)
  const [search, setSearch] = useState('')
  const [onlyScheduled, setOnlyScheduled] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulk, setBulk] = useState({ ids: [], shiftId: '', from: '', to: '', skipSun: false, q: '' })
  const [brush, setBrush] = useState(null) // { shiftId, on, off } | 'clear' | null — click or drag cells to paint it
  const [modeDlg, setModeDlg] = useState({ open: false, shiftId: null, target: 'selection', mode: 'normal', n: '', on: '', off: '' })
  const [confirm, setConfirm] = useState(null) // { cells, changed } waiting for the user's OK
  const dragging = useRef(false)
  const [quickShift, setQuickShift] = useState({ open: false, id: null }) // create / edit a shift in place
  const [showKeys, setShowKeys] = useState(false) // full shortcut list under the grid
  const [overview, setOverview] = useState(null) // { id, name } of the employee whose month is open

  const dates = useMemo(() => buildRange(anchor, view), [anchor, view])
  const months = useMemo(() => monthsOf(dates), [dates])

  const { data: shiftsData } = useQuery({ queryKey: ['shifts'], queryFn: () => shiftService.getShifts() })
  const shifts = useMemo(
    // Every active shift is listed; only the first nine also get a number key.
    () => (shiftsData?.data || []).filter((s) => s.is_active).sort((a, b) => a.start_time.localeCompare(b.start_time)),
    [shiftsData]
  )
  const shiftById = useMemo(() => new Map((shiftsData?.data || []).map((s) => [s.id, s])), [shiftsData])

  const { data: usersData, isLoading: usersLoading } = useQuery({
    queryKey: ['users', { role: 'employee,manager,cashier', branch_id: branchId || undefined, is_active: 'true' }],
    queryFn: () => userService.getUsers({ role: 'employee,manager,cashier', branch_id: branchId || undefined, is_active: 'true', limit: 500 }),
  })
  // Only staff with an employee profile can be scheduled (the API rejects managers/cashiers without one).
  const allEmployees = useMemo(() => (usersData?.data || []).filter((u) => u.employee_details), [usersData])

  const assignmentQueries = useQueries({
    queries: months.map((m) => ({
      queryKey: ['shift-assignments', m],
      queryFn: () => shiftService.getAssignments({ month: m, lean: true }),
    })),
  })
  const assignments = useMemo(
    () => assignmentQueries.flatMap((q) => q.data?.data || []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [assignmentQueries.map((q) => q.dataUpdatedAt).join(',')]
  )
  const lookupMap = useMemo(() => new Map(assignments.map((a) => [`${a.employee_id}|${a.shift_date}`, a])), [assignments])
  const lookup = useCallback((emp, date) => lookupMap.get(`${emp}|${date}`), [lookupMap])
  const employees = useMemo(() => {
    const q = search.trim().toLowerCase()
    let list = q ? allEmployees.filter((e) => e.full_name?.toLowerCase().includes(q)) : allEmployees
    if (onlyScheduled) list = list.filter((e) => dates.some((d) => lookupMap.has(`${employeeId(e)}|${d}`)))
    return list
  }, [allEmployees, search, onlyScheduled, dates, lookupMap])
  const rowIds = useMemo(() => employees.map(employeeId), [employees])

  const selection = rect(cursor, sel)
  const rows = rowIds.length
  const cols = dates.length

  const move = (dr, dc, extend) => {
    const next = { r: clamp(cursor.r + dr, 0, Math.max(rows - 1, 0)), c: clamp(cursor.c + dc, 0, cols - 1) }
    setCursor(next)
    if (!extend) setSel(next)
  }

  // Ctrl/Cmd + arrow: jump straight to the first / last row or day.
  const jump = (dr, dc, extend) => {
    const next = {
      r: dr < 0 ? 0 : dr > 0 ? Math.max(rows - 1, 0) : cursor.r,
      c: dc < 0 ? 0 : dc > 0 ? cols - 1 : cursor.c,
    }
    setCursor(next)
    if (!extend) setSel(next)
  }

  // Keep the active cell in view, so keyboard moves scroll the grid too.
  useEffect(() => {
    gridRef.current?.querySelector(`[data-cell="${cursor.r}-${cursor.c}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [cursor.r, cursor.c, rows, cols])

  const shiftPeriod = useCallback((dir) => {
    if (view === 'month') {
      const d = fromDateStr(anchor)
      setAnchor(toDateStr(new Date(d.getFullYear(), d.getMonth() + dir, 1)))
    } else {
      setAnchor((a) => addDays(a, dir * 7))
    }
    setCursor((c) => ({ ...c, c: 0 }))
    setSel((c) => ({ ...c, c: 0 }))
  }, [view, anchor])

  const switchView = (next) => {
    setView(next)
    setAnchor(next === 'month' ? `${today.slice(0, 7)}-01` : weekStart(today))
    setCursor({ r: 0, c: 0 }); setSel({ r: 0, c: 0 })
  }

  // Write a list of { employeeId, date, shiftId|null } and refresh once.
  const apply = async (cells) => {
    const ops = cells.filter((cell) => (lookup(cell.employeeId, cell.date)?.shift_id ?? null) !== cell.shiftId)
    if (!ops.length) return
    setSaving(true)
    // One request per 2000 cells instead of one per cell (the API is rate limited, and a big selection used to fail partway).
    const cellsOut = ops.map((cell) => ({ employee_id: cell.employeeId, shift_date: cell.date, shift_id: cell.shiftId }))
    const BATCH = 2000
    let error = null
    for (let i = 0; i < cellsOut.length && !error; i += BATCH) {
      try {
        await shiftService.bulkAssign(cellsOut.slice(i, i + BATCH))
      } catch (e) {
        error = e?.response?.data?.error?.message || 'Could not save the shifts'
      }
    }
    await queryClient.invalidateQueries({ queryKey: ['shift-assignments'] })
    queryClient.invalidateQueries({ queryKey: ['attendance-monthly-self'] })
    setSaving(false)
    if (error) toast.error(error)
    else toast.success(`${ops.length} day${ops.length > 1 ? 's' : ''} updated`)
  }

  const bulkDates = (() => {
    const out = []
    if (!bulk.from || !bulk.to || bulk.to < bulk.from) return out
    for (let d = bulk.from; d <= bulk.to && out.length < 400; d = addDays(d, 1)) {
      if (bulk.skipSun && fromDateStr(d).getDay() === 0) continue
      out.push(d)
    }
    return out
  })()
  // No employee ticked = everyone in the list.
  const bulkIds = bulk.ids.length ? bulk.ids : allEmployees.map(employeeId)
  const bulkCells = bulkIds.flatMap((id) => bulkDates.map((date) => ({ employeeId: id, date, shiftId: bulk.shiftId })))
  const bulkReady = bulkIds.length > 0 && bulkDates.length > 0 && !!bulk.shiftId
  const submitBulk = async () => {
    await apply(bulkCells)
    setBulkOpen(false)
  }
  const viewMessage = () => buildMessage(
    employees.flatMap((e) => {
      const byShift = new Map()
      dates.forEach((d) => { const a = lookup(employeeId(e), d); if (a) byShift.set(a.shift_id, [...(byShift.get(a.shift_id) || []), d]) })
      return [...byShift].map(([sid, ds]) => ({ name: e.full_name, shift: shiftById.get(sid), dates: ds }))
    }),
    `Shift schedule · ${title}`
  )

  const selectedCells = (shiftId) => {
    const cells = []
    for (let r = selection.r0; r <= selection.r1; r++) {
      for (let c = selection.c0; c <= selection.c1; c++) cells.push({ employeeId: rowIds[r], date: dates[c], shiftId })
    }
    return cells
  }

  // Write a shift pattern; if it would remove or replace shifts that are already there, ask first.
  const applyPattern = (cells, needsConfirm) => {
    const changed = cells.filter((c) => {
      const cur = lookup(c.employeeId, c.date)?.shift_id ?? null
      return cur !== null && cur !== c.shiftId
    }).length
    if (needsConfirm && changed > 0) setConfirm({ cells, changed })
    else apply(cells)
  }
  const paint = (b) => {
    if (b === 'clear') { apply(selectedCells(null)); return }
    const ids = rowIds.slice(selection.r0, selection.r1 + 1)
    const ds = dates.slice(selection.c0, selection.c1 + 1)
    // A selection that is one column wide runs the pattern down the employees; otherwise along the days of each row.
    const down = selection.c0 === selection.c1 && ids.length > 1
    applyPattern(down ? patternCellsDown(ids, ds[0], b.shiftId, b.on, b.off) : patternCells(ids, ds, b.shiftId, b.on, b.off), b.off > 0)
  }

  const openModeDialog = (shiftId, target) => setModeDlg({ open: true, shiftId, target, mode: 'normal', n: '', on: '', off: '' })
  const submitMode = () => {
    const toInt = (v) => Math.max(1, parseInt(v, 10) || 1)
    const { shiftId, target, mode } = modeDlg
    const b = mode === 'alternate'
      ? { shiftId, on: toInt(modeDlg.n), off: toInt(modeDlg.n) }
      : mode === 'custom'
        ? { shiftId, on: toInt(modeDlg.on), off: toInt(modeDlg.off) }
        : { shiftId, on: 1, off: 0 }
    setModeDlg((d) => ({ ...d, open: false }))
    if (target === 'brush') setBrush(b); else paint(b)
    gridRef.current?.focus({ preventScroll: true })
  }

  const noPaint = useRef(false) // Alt+click selects a cell even while a shift is switched on

  // While drag-selecting, scroll the grid when the pointer nears an edge, and keep the selection under the pointer.
  useEffect(() => {
    let raf = 0
    let pt = null
    const step = () => {
      raf = 0
      const sc = gridRef.current?.parentElement
      if (!dragging.current || !sc || !pt) return
      const r = sc.getBoundingClientRect()
      const left = r.left + 170, top = r.top + 56, right = r.right - 12, bottom = r.bottom - 12 // clear of the sticky name column and header
      const dx = pt.x < left + 24 ? -16 : pt.x > right - 24 ? 16 : 0
      const dy = pt.y < top + 16 ? -12 : pt.y > bottom - 16 ? 12 : 0
      if (dx || dy) sc.scrollBy(dx, dy)
      const cell = document.elementFromPoint(Math.min(Math.max(pt.x, left), right), Math.min(Math.max(pt.y, top), bottom))?.closest('[data-cell]')
      if (cell) {
        const [rr, cc] = cell.dataset.cell.split('-').map(Number)
        setSel((s) => (s.r === rr && s.c === cc ? s : { r: rr, c: cc }))
      }
      if (dx || dy) raf = requestAnimationFrame(step)
    }
    const move = (e) => {
      if (!dragging.current || e.buttons !== 1) return
      pt = { x: e.clientX, y: e.clientY }
      if (!raf) raf = requestAnimationFrame(step)
    }
    window.addEventListener('mousemove', move)
    return () => { window.removeEventListener('mousemove', move); cancelAnimationFrame(raf) }
  }, [])

  const brushRef = useRef(null)
  brushRef.current = brush
  const paintRef = useRef(null)
  useEffect(() => {
    const up = () => {
      if (!dragging.current) return
      dragging.current = false
      const b = brushRef.current
      if (b && !noPaint.current) paintRef.current?.(b)
    }
    window.addEventListener('mouseup', up)
    return () => window.removeEventListener('mouseup', up)
  }, [])

  const onKeyDown = (e) => {
    if (!rows) return
    const k = e.key
    const mod = e.ctrlKey || e.metaKey
    let handled = true

    if (mod && k.toLowerCase() === 'c') {
      clipboard.current = readMatrix(selection, rowIds, dates, lookup)
      toast.message('Copied')
    } else if (mod && k.toLowerCase() === 'v') {
      if (clipboard.current) apply(pasteCells(clipboard.current, { r: selection.r0, c: selection.c0 }, rowIds, dates))
    } else if (mod && k.toLowerCase() === 'a') {
      setCursor({ r: 0, c: 0 }); setSel({ r: Math.max(rows - 1, 0), c: cols - 1 })
    } else if (mod && k === 'ArrowLeft') jump(0, -1, e.shiftKey)
    else if (mod && k === 'ArrowRight') jump(0, 1, e.shiftKey)
    else if (mod && k === 'ArrowUp') jump(-1, 0, e.shiftKey)
    else if (mod && k === 'ArrowDown') jump(1, 0, e.shiftKey)
    // Alt+arrow moves one cell too (the browser would otherwise treat Alt+Left/Right as Back/Forward).
    else if (e.altKey && !mod && k === 'ArrowLeft') move(0, -1, e.shiftKey)
    else if (e.altKey && !mod && k === 'ArrowRight') move(0, 1, e.shiftKey)
    else if (e.altKey && !mod && k === 'ArrowUp') move(-1, 0, e.shiftKey)
    else if (e.altKey && !mod && k === 'ArrowDown') move(1, 0, e.shiftKey)
    else if (mod || e.altKey) {
      handled = false
    } else if (k === 'ArrowLeft' || k === 'h') move(0, -1, e.shiftKey)
    else if (k === 'ArrowRight' || k === 'l') move(0, 1, e.shiftKey)
    else if (k === 'ArrowUp' || k === 'k') move(-1, 0, e.shiftKey)
    else if (k === 'ArrowDown' || k === 'j') move(1, 0, e.shiftKey)
    else if (k === 'Home') { const n = { r: cursor.r, c: 0 }; setCursor(n); if (!e.shiftKey) setSel(n) }
    else if (k === 'End') { const n = { r: cursor.r, c: cols - 1 }; setCursor(n); if (!e.shiftKey) setSel(n) }
    else if (k === 'PageDown') shiftPeriod(1)
    else if (k === 'PageUp') shiftPeriod(-1)
    else if (k === 't') {
      const idx = dates.indexOf(today)
      if (idx >= 0) { const n = { r: cursor.r, c: idx }; setCursor(n); setSel(n) } else { setAnchor(view === 'month' ? `${today.slice(0, 7)}-01` : weekStart(today)) }
    } else if (k === 'Escape') { setSel(cursor); setBrush(null) }
    else if (/^[1-9]$/.test(k)) {
      const shift = shifts[Number(k) - 1]
      if (shift) openModeDialog(shift.id, 'selection'); else toast.error(`No shift #${k}`)
    } else if (k === 'Delete' || k === 'Backspace' || k === '0') apply(selectedCells(null))
    else if (k === 'f') {
      const v = lookup(rowIds[cursor.r], dates[cursor.c])?.shift_id ?? null
      apply(dates.slice(cursor.c).map((date) => ({ employeeId: rowIds[cursor.r], date, shiftId: v })))
    } else if (k === 'd') {
      const v = lookup(rowIds[cursor.r], dates[cursor.c])?.shift_id ?? null
      apply(rowIds.map((id) => ({ employeeId: id, date: dates[cursor.c], shiftId: v })))
    } else handled = false

    if (handled) e.preventDefault()
  }

  paintRef.current = paint

  const coverage = useMemo(
    () => dates.map((d) => rowIds.filter((id) => lookup(id, d)).length),
    [dates, rowIds, lookup]
  )
  const emptyCount = useMemo(
    () => rowIds.reduce((n, id) => n + dates.filter((d) => d >= today && !lookup(id, d)).length, 0),
    [rowIds, dates, lookup, today]
  )

  const title = view === 'month'
    ? fromDateStr(anchor).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
    : `${fromDateStr(dates[0]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })} – ${fromDateStr(dates[6]).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`

  const renderImage = () => {
    const week = view === 'week'
    const list = employees.filter((e) => dates.some((d) => lookup(employeeId(e), d)))
    const nRows = list.length
    const cw = week ? 130 : 66, rh = week ? 46 : 36, nameW = 190, top = 118, scale = 2
    const W = nameW + cw * cols + 24
    const cv = document.createElement('canvas')
    // Legend: only the shifts that appear in this image, wrapped to the image width.
    const used = shifts.filter((s) => list.some((e) => dates.some((d) => lookup(employeeId(e), d)?.shift_id === s.id)))
    const measure = cv.getContext('2d')
    measure.font = '500 13px Inter, system-ui, sans-serif'
    let x = 12, line = 0
    const legend = used.map((s) => {
      const label = `${s.name} ${s.start_time}–${s.end_time}`
      const width = 18 + measure.measureText(label).width + 20
      if (x > 12 && x + width > W) { x = 12; line += 1 }
      const item = { s, label, x, y: 56 + line * 22 }
      x += width
      return item
    })
    const extra = line * 22
    const H = top + extra + rh * nRows + 24
    cv.width = W * scale; cv.height = H * scale
    const g = cv.getContext('2d')
    g.scale(scale, scale)
    const font = (w, px) => { g.font = `${w} ${px}px Inter, system-ui, sans-serif` }
    g.fillStyle = '#fff'; g.fillRect(0, 0, W, H)
    g.fillStyle = '#111827'; font(700, 20); g.textBaseline = 'middle'
    g.fillText(`Shift schedule · ${title}`, 12, 24)
    font(500, 13)
    legend.forEach(({ s, label, x: lx, y: ly }) => {
      g.fillStyle = s.color_code; g.beginPath(); g.arc(lx + 6, ly, 6, 0, 7); g.fill()
      g.fillStyle = '#374151'; g.fillText(label, lx + 18, ly)
    })
    const y0 = 80 + extra
    g.fillStyle = '#f3f4f6'; g.fillRect(0, y0, W, top - 80)
    g.fillStyle = '#6b7280'; font(600, 11); g.fillText('EMPLOYEE', 12, y0 + 19)
    dates.forEach((d, c) => {
      const dt = fromDateStr(d), x = nameW + c * cw
      g.fillStyle = dt.getDay() === 0 ? '#dc2626' : '#111827'; g.textAlign = 'center'
      font(600, 12); g.fillText(DAY[dt.getDay()], x + cw / 2, y0 + 12)
      font(400, 11); g.fillText(`${dt.getDate()} ${dt.toLocaleDateString('en-IN', { month: 'short' })}`, x + cw / 2, y0 + 28)
      g.textAlign = 'left'
    })
    g.strokeStyle = '#e5e7eb'
    list.forEach((emp, r) => {
      const id = employeeId(emp), y = top + extra + r * rh
      g.fillStyle = '#111827'; font(500, 13); g.fillText(emp.full_name.slice(0, 22), 12, y + rh / 2)
      g.beginPath(); g.moveTo(0, y + rh); g.lineTo(W, y + rh); g.stroke()
      dates.forEach((d, c) => {
        const a = lookup(id, d), sh = a && shiftById.get(a.shift_id), x = nameW + c * cw
        if (!sh) return
        g.fillStyle = sh.color_code; g.beginPath(); g.roundRect(x + 3, y + 4, cw - 6, rh - 8, 5); g.fill()
        g.fillStyle = '#fff'; g.textAlign = 'center'
        if (week) { font(600, 12); g.fillText(sh.name, x + cw / 2, y + rh / 2 - 7); font(400, 10); g.fillText(`${sh.start_time}–${sh.end_time}`, x + cw / 2, y + rh / 2 + 8) }
        else { font(600, 10); g.fillText(sh.name.slice(0, 8), x + cw / 2, y + rh / 2) }
        g.textAlign = 'left'
      })
    })
    return cv
  }
  const exportImage = (mode) => {
    if (!rows) return
    if (!employees.some((e) => dates.some((d) => lookup(employeeId(e), d)))) { toast.error('No shifts assigned in this period'); return }
    renderImage().toBlob(async (blob) => {
      if (!blob) return
      if (mode === 'copy') {
        try {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
          toast.success('Image copied — paste it in WhatsApp / chat')
          return
        } catch { toast.message('Copy not supported here — downloading instead') }
      }
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob); a.download = `shift-schedule-${dates[0]}.png`; a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    })
  }

  return (
    <div className="space-y-3">
      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-md border bg-background">
          <Button variant="ghost" size="icon" aria-label="Previous" onClick={() => shiftPeriod(-1)}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="min-w-[170px] px-2 text-center text-sm font-semibold">{title}</span>
          <Button variant="ghost" size="icon" aria-label="Next" onClick={() => shiftPeriod(1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <div className="flex rounded-md border bg-secondary p-0.5">
          {['week', 'month'].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => { switchView(v); gridRef.current?.focus({ preventScroll: true }) }}
              className={cn('rounded px-3 py-1 text-[13px] font-medium capitalize outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                view === v ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground')}
            >
              {v}
            </button>
          ))}
        </div>
        <input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setCursor({ r: 0, c: cursor.c }); setSel({ r: 0, c: cursor.c }) }}
          onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'Enter') { e.preventDefault(); gridRef.current?.focus({ preventScroll: true }) } }}
          placeholder="Find employee…  (/)"
          aria-label="Find employee"
          className="h-9 w-48 rounded-md border border-input bg-background px-3 text-sm outline-none focus:border-ring focus:ring-[3px] focus:ring-ring/15"
        />
        <label className="flex cursor-pointer items-center gap-1.5 text-[13px]">
          <input type="checkbox" checked={onlyScheduled} onChange={(e) => setOnlyScheduled(e.target.checked)} /> Only scheduled staff
        </label>
        <div className="ml-auto flex items-center gap-2 text-xs text-muted-foreground">
          {saving && <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving…</>}
          <Button size="sm" onClick={() => { setBulk((b) => ({ ...b, from: b.from || today, to: b.to || today, shiftId: b.shiftId || shifts[0]?.id || '' })); setBulkOpen(true) }}>Assign shift to dates</Button>
          <Button variant="outline" size="sm" onClick={() => { const m = viewMessage(); if (m) copyText(m); else toast.error('No shifts assigned in this period') }} disabled={!rows}>Copy message</Button>
          <Button variant="outline" size="sm" onClick={() => exportImage('copy')} disabled={!rows}><Copy className="mr-1.5 h-3.5 w-3.5" /> Copy image</Button>
          <Button variant="outline" size="sm" onClick={() => exportImage('save')} disabled={!rows}><Download className="mr-1.5 h-3.5 w-3.5" /> Save image</Button>
        </div>
      </div>

      {/* Brush: pick a shift, then click or drag over days to assign it */}
      <div className="flex flex-wrap items-center gap-2" aria-label="Shift keys">
        <span className="text-xs font-medium text-muted-foreground">Pick a shift, then click or drag on the days:</span>
        {shifts.length === 0 && <p className="text-sm text-muted-foreground">Add your first shift with “New shift”.</p>}
        {shifts.map((s, i) => (
          <span key={s.id} className="inline-flex items-center">
          <button
            type="button"
            onClick={() => { if (brush?.shiftId === s.id) setBrush(null); else openModeDialog(s.id, 'brush') }}
            className={cn('inline-flex items-center gap-2 rounded-md border bg-card px-2.5 py-1 text-[13px] outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50',
              brush?.shiftId === s.id && 'ring-2 ring-primary')}
          >
            {i < 9 && <Kbd>{i + 1}</Kbd>}
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color_code }} />
            <span className="font-medium">{s.name}</span>
            <span className="text-xs text-muted-foreground">{s.start_time}–{s.end_time}</span>
          </button>
          <button
            type="button"
            onClick={() => setQuickShift({ open: true, id: s.id })}
            title={`Edit ${s.name}`}
            aria-label={`Edit shift ${s.name}`}
            className="ml-0.5 grid h-6 w-6 place-items-center rounded text-muted-foreground outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <Pencil className="h-3 w-3" />
          </button>
          </span>
        ))}
        <button
          type="button"
          onClick={() => setQuickShift({ open: true, id: null })}
          className="inline-flex items-center gap-1 rounded-md border border-dashed px-2.5 py-1 text-[13px] text-primary outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <Plus className="h-3.5 w-3.5" /> New shift
        </button>
        <button
          type="button"
          onClick={() => { setBrush(brush === 'clear' ? null : 'clear'); gridRef.current?.focus({ preventScroll: true }) }}
          className={cn('inline-flex items-center gap-2 rounded-md border border-dashed px-2.5 py-1 text-[13px] text-muted-foreground outline-none hover:bg-secondary focus-visible:ring-2 focus-visible:ring-ring/50',
            brush === 'clear' && 'ring-2 ring-primary')}
        >
          <Kbd>Del</Kbd> Clear
        </button>
        {brush && (
          <span className="inline-flex items-center gap-2 rounded-md bg-primary/10 px-2 py-1 text-xs">
            <b>{brush === 'clear' ? 'Clearing' : `Assigning ${shiftById.get(brush.shiftId)?.name || ''}`}</b> — click or drag cells to apply · <Kbd>Alt</Kbd>+click only selects · <Kbd>Esc</Kbd> stops
            <button type="button" onClick={() => setBrush(null)} className="text-primary underline">Stop assigning</button>
          </span>
        )}
      </div>

      {emptyCount > 0 && (
        <p className="rounded-md border border-warning/25 bg-warning/10 px-3 py-2 text-xs text-foreground">
          {emptyCount} upcoming day{emptyCount > 1 ? 's have' : ' has'} no shift in this view. Without a shift, no late penalty is calculated for that day.
        </p>
      )}

      {/* Grid */}
      <div className="max-h-[calc(100vh-300px)] min-h-[280px] overflow-auto rounded-xl border bg-card">
        {usersLoading ? (
          <div className="grid place-items-center py-16"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
        ) : !rows ? (
          <p className="py-12 text-center text-sm text-muted-foreground">No employees to schedule.</p>
        ) : (
          <div
            ref={gridRef}
            role="grid"
            tabIndex={0}
            aria-label="Shift roster. Arrow keys move, number keys set a shift, Delete clears."
            onKeyDown={onKeyDown}
            onMouseDown={(e) => {
              const cell = e.target.closest('[data-cell]')
              if (!cell || e.button !== 0) return
              const [r, c] = cell.dataset.cell.split('-').map(Number)
              const n = { r, c }
              if (e.shiftKey) setSel(n)
              else { setCursor(n); setSel(n) }
              dragging.current = true
              noPaint.current = e.altKey
              gridRef.current?.focus({ preventScroll: true })
            }}
            onMouseOver={(e) => {
              if (!dragging.current || e.buttons !== 1) return
              const cell = e.target.closest('[data-cell]')
              if (!cell) return
              const [r, c] = cell.dataset.cell.split('-').map(Number)
              setSel((cur) => (cur.r === r && cur.c === c ? cur : { r, c }))
            }}
            style={{ minWidth: 150 + cols * 84 }}
            className="select-none outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
          >
            <div role="row" className="sticky top-0 z-10 flex border-b bg-secondary/80 backdrop-blur">
              <div className="sticky left-0 z-20 w-40 shrink-0 bg-secondary px-3 py-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">Employee</div>
              {dates.map((d, c) => {
                const dt = fromDateStr(d)
                const weekend = dt.getDay() === 0
                return (
                  <div key={d} role="columnheader" onMouseDown={() => { setCursor({ r: 0, c }); setSel({ r: rows - 1, c }); gridRef.current?.focus({ preventScroll: true }) }} className={cn('min-w-[84px] flex-1 cursor-pointer px-1 py-1.5 text-center text-xs', d === today && 'text-primary font-semibold', weekend && 'text-destructive', c === cursor.c && 'bg-accent')}>
                    <div className="font-medium">{DAY[dt.getDay()]}</div>
                    <div className="text-[11px] opacity-80">{dt.getDate()} {dt.toLocaleDateString('en-IN', { month: 'short' })}</div>
                  </div>
                )
              })}
            </div>

            {employees.map((emp, r) => {
              const id = employeeId(emp)
              return (
                <div key={id} role="row" className="flex border-b last:border-b-0">
                  <div
                    onMouseDown={() => { setCursor({ r, c: 0 }); setSel({ r, c: cols - 1 }); gridRef.current?.focus({ preventScroll: true }) }}
                    className={cn('sticky left-0 z-10 w-40 shrink-0 cursor-pointer truncate bg-card px-3 py-1.5 text-[13px] leading-tight', r === cursor.r && 'bg-accent font-medium')}
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={() => setOverview({ id, name: emp.full_name })}
                      title="Attendance, fines, salary and incentives"
                      aria-label={`Details for ${emp.full_name}`}
                      className="float-right ml-1 mt-0.5 grid h-5 w-5 place-items-center rounded text-muted-foreground outline-none hover:bg-secondary hover:text-primary focus-visible:ring-2 focus-visible:ring-ring/50"
                    >
                      <Info className="h-3.5 w-3.5" />
                    </button>
                    {emp.full_name}
                    <span className="block text-[10px] text-muted-foreground">{emp.employee_details?.employee_code || emp.role}</span>
                  </div>
                  {dates.map((d, c) => {
                    const a = lookup(id, d)
                    const shift = a ? shiftById.get(a.shift_id) : null
                    const selected = inRect(selection, r, c)
                    const isCursor = r === cursor.r && c === cursor.c
                    return <RosterCell key={d} shift={shift} date={d} today={today} selected={selected} isCursor={isCursor} r={r} c={c} />
                  })}
                </div>
              )
            })}

            <div role="row" className="flex border-t bg-secondary/50 text-[11px] text-muted-foreground">
              <div className="sticky left-0 z-10 w-40 shrink-0 bg-secondary px-3 py-1">Scheduled</div>
              {coverage.map((n, c) => (
                <div key={dates[c]} className={cn('min-w-[84px] flex-1 py-1 text-center', n < rows && dates[c] >= today && 'text-warning font-medium')}>
                  {n}/{rows}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Key hints: one quiet line, expandable */}
      <div className="rounded-md border bg-secondary/30 px-3 py-2 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {ESSENTIAL_KEYS.map(([keys, label]) => (
            <span key={label} className="inline-flex items-center gap-1">
              {keys.map((k) => <Kbd key={k}>{k}</Kbd>)} {label}
            </span>
          ))}
          <button
            type="button"
            onClick={() => setShowKeys((v) => !v)}
            aria-expanded={showKeys}
            className="ml-auto inline-flex items-center gap-1 rounded text-primary outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            {showKeys ? 'Hide shortcuts' : 'All shortcuts'}
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', showKeys && 'rotate-180')} />
          </button>
        </div>
        {showKeys && (
          <div className="mt-3 grid gap-x-6 gap-y-3 border-t pt-3 sm:grid-cols-2 lg:grid-cols-4">
            {KEY_GROUPS.map(([group, items]) => (
              <div key={group}>
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-foreground/70">{group}</div>
                <ul className="space-y-1.5">
                  {items.map(([keys, label]) => (
                    <li key={label + keys.join('')} className="flex items-start gap-2">
                      <span className="flex shrink-0 items-center gap-0.5">{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>
                      <span>{label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>

      <ShiftQuickDialog open={quickShift.open} shiftId={quickShift.id} onOpenChange={(o) => setQuickShift((q) => ({ ...q, open: o }))} />
      <EmployeeOverviewDialog
        open={!!overview}
        onOpenChange={(o) => { if (!o) setOverview(null) }}
        employeeId={overview?.id}
        name={overview?.name}
        month={(dates[0] || today).slice(0, 7)}
      />

      {/* How should the picked shift be assigned? */}
      <Dialog open={modeDlg.open} onOpenChange={(o) => setModeDlg((d) => ({ ...d, open: o }))}>
        <DialogContent
          className="sm:max-w-[460px]"
          onKeyDown={(e) => { if (e.key === 'Enter' && e.target.tagName !== 'BUTTON') { e.preventDefault(); submitMode() } }}
        >
          <DialogHeader>
            <DialogTitle>
              How should {shiftById.get(modeDlg.shiftId)?.name || 'this shift'} be assigned?
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {[
              ['normal', 'Normal shift', 'Assign this shift on every selected day.'],
              ['alternate', 'Alternate days', 'Shift for N days, then N days off, and repeat.'],
              ['custom', 'Custom pattern', 'Choose how many days on and how many days off.'],
            ].map(([value, label, help]) => (
              <label
                key={value}
                className={cn('flex cursor-pointer items-start gap-3 rounded-md border p-3 hover:bg-secondary/60', modeDlg.mode === value && 'border-primary bg-primary/5')}
              >
                <input
                  type="radio" name="assign-mode" className="mt-1" autoFocus={value === 'normal'}
                  checked={modeDlg.mode === value} onChange={() => setModeDlg((d) => ({ ...d, mode: value }))}
                />
                <span className="flex-1">
                  <span className="block text-sm font-medium">{label}</span>
                  <span className="block text-xs text-muted-foreground">{help}</span>
                  {value === 'alternate' && modeDlg.mode === 'alternate' && (
                    <span className="mt-2 flex items-center gap-2 text-sm">
                      Alternate every
                      <input
                        type="number" min={1} max={31} value={modeDlg.n} placeholder="1" autoFocus
                        onChange={(e) => setModeDlg((d) => ({ ...d, n: e.target.value }))}
                        className="h-8 w-16 rounded-md border border-input bg-background px-2 text-sm placeholder:text-muted-foreground/50"
                      />
                      day(s)
                    </span>
                  )}
                  {value === 'custom' && modeDlg.mode === 'custom' && (
                    <span className="mt-2 flex flex-wrap items-center gap-2 text-sm">
                      <input
                        type="number" min={1} max={31} value={modeDlg.on} placeholder="1" autoFocus aria-label="Days on"
                        onChange={(e) => setModeDlg((d) => ({ ...d, on: e.target.value }))}
                        className="h-8 w-16 rounded-md border border-input bg-background px-2 text-sm placeholder:text-muted-foreground/50"
                      />
                      day(s) on,
                      <input
                        type="number" min={1} max={31} value={modeDlg.off} placeholder="1" aria-label="Days off"
                        onChange={(e) => setModeDlg((d) => ({ ...d, off: e.target.value }))}
                        className="h-8 w-16 rounded-md border border-input bg-background px-2 text-sm placeholder:text-muted-foreground/50"
                      />
                      day(s) off
                    </span>
                  )}
                </span>
              </label>
            ))}
            {modeDlg.mode !== 'normal' && (
              <p className="text-xs text-muted-foreground">Off days are left as they are, so another shift can fill them. You'll be asked before an existing shift is replaced.</p>
            )}
            <p className="text-xs text-muted-foreground"><Kbd>Enter</Kbd> to apply · <Kbd>Esc</Kbd> to cancel</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setModeDlg((d) => ({ ...d, open: false }))}>Cancel</Button>
            <Button onClick={submitMode}>{modeDlg.target === 'brush' ? 'Assign' : 'Apply to selected cells'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Existing shifts would be removed or replaced — confirm first */}
      <Dialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null) }}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader><DialogTitle>Replace existing shifts?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">
            {confirm?.changed} shift{confirm?.changed > 1 ? 's' : ''} already assigned in the selected cells will be removed or replaced by this pattern.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(null)}>Cancel</Button>
            <Button autoFocus onClick={() => { const c = confirm; setConfirm(null); apply(c.cells) }}>Continue</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Assign shift to a date range</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="text-sm">Shift</div>
            <SelectField value={bulk.shiftId} onChange={(e) => setBulk({ ...bulk, shiftId: e.target.value })}>
              {shifts.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.start_time}–{s.end_time})</option>)}
            </SelectField>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm">From<input type="date" value={bulk.from} onChange={(e) => setBulk({ ...bulk, from: e.target.value, to: bulk.to < e.target.value ? e.target.value : bulk.to })} className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm" /></label>
              <label className="text-sm">To<input type="date" value={bulk.to} min={bulk.from} onChange={(e) => setBulk({ ...bulk, to: e.target.value })} className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm" /></label>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={bulk.skipSun} onChange={(e) => setBulk({ ...bulk, skipSun: e.target.checked })} /> Skip Sundays</label>
            <div>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span>Employees ({bulk.ids.length ? `${bulk.ids.length} selected` : 'none selected = everyone'})</span>
                <span className="space-x-3 text-xs text-primary">
                  <button type="button" onClick={() => setBulk({ ...bulk, ids: allEmployees.map(employeeId) })}>All</button>
                  <button type="button" onClick={() => setBulk({ ...bulk, ids: [] })}>None</button>
                </span>
              </div>
              <input value={bulk.q} onChange={(e) => setBulk({ ...bulk, q: e.target.value })} placeholder="Find employee…" className="mb-2 h-9 w-full rounded-md border border-input bg-background px-3 text-sm" />
              <div className="max-h-56 overflow-y-auto rounded-md border">
                {allEmployees.filter((e) => e.full_name?.toLowerCase().includes(bulk.q.trim().toLowerCase())).map((e) => {
                  const id = employeeId(e)
                  return (
                    <label key={id} className="flex cursor-pointer items-center gap-2 border-b px-3 py-1.5 text-sm last:border-b-0 hover:bg-secondary">
                      <input type="checkbox" checked={bulk.ids.includes(id)} onChange={() => setBulk({ ...bulk, ids: bulk.ids.includes(id) ? bulk.ids.filter((x) => x !== id) : [...bulk.ids, id] })} />
                      {e.full_name} <span className="text-xs text-muted-foreground">{e.employee_details?.employee_code}</span>
                    </label>
                  )
                })}
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{bulkIds.length} employee(s) × {bulkDates.length} day(s) = {bulkIds.length * bulkDates.length} assignments. Existing shifts on those days are replaced.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkOpen(false)}>Cancel</Button>
            <Button onClick={submitBulk} disabled={saving || !bulkReady}>Assign</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

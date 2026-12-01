/** Formatting and arrival rules for the day-by-day attendance grid in payroll. */

const toMinutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))

/** 14.07 (decimal hours) → "14:04". */
export function clockHours(hours) {
  const mins = Math.round((Number(hours) || 0) * 60)
  return `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`
}

/** 15 → "15m", 80 → "1h 20m", 120 → "2h". */
export function duration(mins) {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  if (!h) return `${m}m`
  return m ? `${h}h ${m}m` : `${h}h`
}

/**
 * How the person arrived against the shift start, from "HH:MM" strings:
 * early or late by so many minutes; null when on the dot or there is nothing to compare.
 * The shift's grace time only matters to fines, so it is not shown here.
 */
export function arrival(checkIn, start) {
  if (!/^\d\d:\d\d/.test(checkIn || '') || !/^\d\d:\d\d/.test(start || '')) return null
  let diff = toMinutes(checkIn) - toMinutes(start)
  if (diff < -720) diff += 1440 // night shift, checked in after midnight
  if (diff > 1080) diff -= 1440 // shift starting just after midnight, checked in before it
  if (diff === 0) return null
  return { kind: diff < 0 ? 'early' : 'late', minutes: Math.abs(diff) }
}

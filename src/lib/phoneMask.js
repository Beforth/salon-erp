const isNumber = (v) => /^\+?[\d\s]+$/.test(v)

/**
 * Digits show in blocks of four: once the next block starts, the ones before turn into stars.
 * "1234" → "1234", "12345" → "****5", "9876543210" → "********10". Names are left alone.
 */
export function maskTypedPhone(value) {
  if (!value || !isNumber(value)) return value
  const hidden = Math.floor((value.length - 1) / 4) * 4
  return '*'.repeat(hidden) + value.slice(hidden)
}

/**
 * Works out the real text after an edit made to the starred text.
 * `shown` is what was on screen, `next` what the box holds now, `caret` the cursor in `next`.
 */
export function applyTyping(real, shown, next, caret) {
  const end = caret ?? next.length
  const after = next.length - end // characters after the cursor were not touched
  const limit = Math.min(end, shown.length - after)
  let start = 0
  while (start < limit && shown[start] === next[start]) start += 1
  return real.slice(0, start) + next.slice(start, end) + real.slice(real.length - after)
}

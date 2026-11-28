import { useCallback } from 'react'
import { useSearchParams } from 'react-router-dom'

/** useState-like value stored in the URL (?key=value) so a refresh keeps it. Default values are left out of the URL. */
export function useUrlState(key, fallback) {
  const [params, setParams] = useSearchParams()
  const value = params.get(key) ?? fallback
  const set = useCallback((next) => {
    // Start from the live URL, not the render snapshot, so two updates in one click don't overwrite each other.
    const out = new URLSearchParams(window.location.search)
    const cur = out.get(key) ?? fallback
    const v = typeof next === 'function' ? next(cur) : next
    if (v == null || v === '' || v === fallback) out.delete(key); else out.set(key, v)
    setParams(out, { replace: true })
  }, [key, fallback, setParams])
  return [value, set]
}

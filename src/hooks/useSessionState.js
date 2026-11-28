import { useEffect, useState } from 'react'

/** useState that survives leaving the page and coming back (kept for this browser tab only). */
export function useSessionState(key, initial) {
  const [value, setValue] = useState(() => {
    try {
      const saved = sessionStorage.getItem(key)
      return saved === null ? initial : JSON.parse(saved)
    } catch { return initial }
  })
  useEffect(() => { sessionStorage.setItem(key, JSON.stringify(value)) }, [key, value])
  return [value, setValue]
}

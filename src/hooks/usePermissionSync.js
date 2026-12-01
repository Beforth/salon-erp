import { useEffect } from 'react'
import { useDispatch } from 'react-redux'
import { authService } from '@/services/auth.service'
import { setUser } from '@/store/slices/authSlice'

const REFRESH_MS = 60 * 1000

/** Picks up permission changes made by the owner without signing in again. */
export function usePermissionSync() {
  const dispatch = useDispatch()

  useEffect(() => {
    let active = true
    const refresh = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const res = await authService.me()
        if (!active || !res?.data) return
        localStorage.setItem('user', JSON.stringify(res.data))
        dispatch(setUser(res.data))
      } catch {
        // Keep the current permissions; an expired session is handled by the API client.
      }
    }
    const timer = setInterval(refresh, REFRESH_MS)
    window.addEventListener('focus', refresh)
    return () => {
      active = false
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [dispatch])
}

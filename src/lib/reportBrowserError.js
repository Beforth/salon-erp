import api from '@/services/api'

// Errors that happen in the browser go to our own backend, which tells the PQ platform.
// At most five for each page view; failed API calls (axios errors) are known to the server already.
let sent = 0
const MAX_PER_PAGE_VIEW = 5
const IGNORED = /ResizeObserver loop|Script error|Loading chunk|Failed to fetch dynamically imported module/i

export function reportBrowserError(error) {
  try {
    if (sent >= MAX_PER_PAGE_VIEW || error?.isAxiosError) return
    const message = String(error?.message ?? error ?? '').slice(0, 300)
    if (!message || IGNORED.test(message)) return
    sent += 1
    api.post('/client-errors', {
      message,
      stack: String(error?.stack ?? '').slice(0, 4000),
      page: window.location.pathname,
    }).catch(() => {})
  } catch { /* reporting must never break the page */ }
}

export function installBrowserErrorReporting() {
  window.addEventListener('error', (e) => reportBrowserError(e.error ?? e.message))
  window.addEventListener('unhandledrejection', (e) => reportBrowserError(e.reason))
}

import React from 'react'
import ReactDOM from 'react-dom/client'
import { Provider } from 'react-redux'
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import AuthInitializer from './components/auth/AuthInitializer'
import { store } from './store/store'
import { Toaster } from './components/ui/sonner'
import PwaUpdatePrompt from './components/PwaUpdatePrompt'
import ErrorBoundary from './components/ErrorBoundary'
import { installBrowserErrorReporting } from './lib/reportBrowserError'
import './styles/globals.css'

// Data in this app changes from many places (billing, check-ins, the biometric machine, other devices),
// so cached lists must not linger, but every screen must not reload at once either:
//  - a successful write marks queries stale without refetching them. The screen that saved refreshes
//    its own data (each mutation invalidates its keys); every other screen reloads when next opened;
//  - data older than 60 s is refetched when a page is opened again. Coming back to the tab does NOT reload
//    everything; only the live screens below ask for that (the rest are polled or reloaded on open);
//  - reference data (branches, catalog, settings) changes rarely, so it is kept for 10 minutes and a save elsewhere
//    does not mark it stale. A screen that edits it invalidates its own key.
const REFERENCE_DATA = ['branches', 'skills', 'services', 'packages', 'expense-categories', 'token-categories', 'upi-accounts', 'suppliers', 'settings', 'license', 'docs', 'incentive-configs']
const queryClient = new QueryClient({
  mutationCache: new MutationCache({
    onSuccess: () => {
      queryClient.invalidateQueries({ refetchType: 'none', predicate: (q) => !REFERENCE_DATA.includes(q.queryKey[0]) })
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60,
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
      retry: 1,
    },
  },
})
REFERENCE_DATA.forEach((key) => queryClient.setQueryDefaults([key], { staleTime: 1000 * 60 * 10 }))

// Dev only: logs every query that goes to the server and the likely reason, so wasted calls are easy to spot.
// Open the browser console and filter by "[fetch]". `window.__fetchSummary()` prints a count per query.
if (import.meta.env.DEV) {
  let lastFocus = 0
  let lastMutation = 0
  const counts = {}
  window.addEventListener('focus', () => { lastFocus = Date.now() })
  queryClient.getMutationCache().subscribe((e) => { if (e.type === 'updated' && e.mutation.state.status === 'success') lastMutation = Date.now() })
  queryClient.getQueryCache().subscribe((e) => {
    if (e.type !== 'updated' || e.action.type !== 'fetch') return
    const now = Date.now()
    const q = e.query
    const reason = now - lastFocus < 500 ? 'window focus' : now - lastMutation < 800 ? 'after a save' : q.state.dataUpdateCount === 0 ? 'first load' : q.observers.some((o) => o.options.refetchInterval) ? 'polling' : 'page opened / filter changed'
    const name = String(q.queryKey[0])
    counts[name] = (counts[name] || 0) + 1
    console.debug(`[fetch] ${name} — ${reason}`, q.queryKey)
  })
  window.__fetchSummary = () => console.table(Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([query, calls]) => ({ query, calls })))
}

installBrowserErrorReporting()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
    <Provider store={store}>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <AuthInitializer>
            <App />
          </AuthInitializer>
          <Toaster />
          <PwaUpdatePrompt />
        </BrowserRouter>
      </QueryClientProvider>
    </Provider>
    </ErrorBoundary>
  </React.StrictMode>,
)

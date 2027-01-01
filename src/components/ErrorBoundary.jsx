import React from 'react'
import { reportBrowserError } from '@/lib/reportBrowserError'

/** A screen that crashes shows a message and a reload button, not a white page, and the error is reported. */
export default class ErrorBoundary extends React.Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch(error) {
    reportBrowserError(error)
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-lg font-semibold">Something went wrong on this screen.</p>
        <p className="text-sm text-gray-500">The problem has been reported. Reload to continue.</p>
        <button className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white" onClick={() => window.location.reload()}>
          Reload
        </button>
      </div>
    )
  }
}

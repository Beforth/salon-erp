/** "2026-12-29" -> "Tue, 29 Dec" */
export const shortDate = (date) => new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })
export const apiError = (err, fallback) => err.response?.data?.error?.message || fallback

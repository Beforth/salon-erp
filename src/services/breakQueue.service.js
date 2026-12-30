import api from './api'

// Break types, "why not the next in the queue" reasons, and the log of those choices.
export const breakQueueService = {
  getBreakTypes: ({ all = false } = {}) => api.get('/break-queue/break-types', { params: all ? { all: true } : {} }),
  createBreakType: (data) => api.post('/break-queue/break-types', data),
  updateBreakType: (id, data) => api.put(`/break-queue/break-types/${id}`, data),
  deleteBreakType: (id) => api.delete(`/break-queue/break-types/${id}`),

  // With a branch, each reason also says what it costs there.
  getReasons: ({ all = false, branchId } = {}) => api.get('/break-queue/override-reasons', { params: { ...(all ? { all: true } : {}), ...(branchId ? { branch_id: branchId } : {}) } }),
  createReason: (data) => api.post('/break-queue/override-reasons', data),
  updateReason: (id, data) => api.put(`/break-queue/override-reasons/${id}`, data),
  deleteReason: (id) => api.delete(`/break-queue/override-reasons/${id}`),

  getBreaks: (params) => api.get('/break-queue/breaks', { params }),
  getOverrides: (params) => api.get('/break-queue/overrides', { params }),
}

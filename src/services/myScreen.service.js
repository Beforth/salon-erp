import api from './api'

export const myScreenService = {
  getSummary: () => api.get('/me/summary'),
  getAssignedWork: () => api.get('/me/work'),
  applyLeave: (data) => api.post('/me/leave', data),
  cancelLeave: (id) => api.delete(`/me/leave/${id}`),
  getLeaveRequests: () => api.get('/leave-requests'),
  reviewLeave: (id, data) => api.post(`/leave-requests/${id}/review`, data),
  getNotices: () => api.get('/notices'),
  addNotice: (data) => api.post('/notices', data),
  removeNotice: (id) => api.delete(`/notices/${id}`),
}

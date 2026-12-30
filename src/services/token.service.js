import api from './api'

export const tokenService = {
  getOpenTokens: (params) => api.get('/tokens', { params }),

  getToken: (id) => api.get(`/tokens/${id}`),

  lookupToken: ({ branchId, number }) =>
    api.get('/tokens/lookup', { params: { branch_id: branchId, number } }),

  createToken: (data) => api.post('/tokens', data),

  // Who would take each service, for the token form.
  suggestStaff: (data) => api.post('/tokens/suggest-staff', data),

  getCategories: (params) => api.get('/tokens/categories', { params }),

  createCategory: (data) => api.post('/tokens/categories', data),

  updateCategory: (id, data) => api.put(`/tokens/categories/${id}`, data),

  cancelToken: (id) => api.post(`/tokens/${id}/cancel`),

  // The employee serving the token finished, or said no to it.
  completeAssignment: (id, employeeId) => api.post(`/tokens/${id}/done`, { employee_id: employeeId }),

  refuseAssignment: (id, employeeId, reason) => api.post(`/tokens/${id}/refuse`, { employee_id: employeeId, ...reason }),

  // Choosing or changing the staff on a service of an open token.
  getStaff: (id, assignmentId) => api.get(`/tokens/${id}/assignments/${assignmentId}/staff`),

  setStaff: (id, assignmentId, data) => api.post(`/tokens/${id}/assignments/${assignmentId}/staff`, data),

  // Offer the waiting work again, including to employees who passed on it.
  retryAssignment: (id) => api.post(`/tokens/${id}/retry`),
}

import api from './api'

export const tokenService = {
  getOpenTokens: (params) => api.get('/tokens', { params }),

  getToken: (id) => api.get(`/tokens/${id}`),

  lookupToken: ({ branchId, number }) =>
    api.get('/tokens/lookup', { params: { branch_id: branchId, number } }),

  createToken: (data) => api.post('/tokens', data),

  getCategories: (params) => api.get('/tokens/categories', { params }),

  createCategory: (data) => api.post('/tokens/categories', data),

  updateCategory: (id, data) => api.put(`/tokens/categories/${id}`, data),

  cancelToken: (id) => api.post(`/tokens/${id}/cancel`),
}

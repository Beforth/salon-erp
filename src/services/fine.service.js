import api from './api'

export const fineService = {
  getFines: (params) => api.get('/fines', { params }),
  createFine: (data) => api.post('/fines', data),
  updateFine: (id, data) => api.put(`/fines/${id}`, data),
  deleteFine: (id) => api.delete(`/fines/${id}`),

  getFineTypes: (params) => api.get('/fines/types', { params }),
  createFineType: (data) => api.post('/fines/types', data),
  updateFineType: (id, data) => api.put(`/fines/types/${id}`, data),
  deleteFineType: (id) => api.delete(`/fines/types/${id}`),
}

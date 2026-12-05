import api from './api'

// Kinds of staff (Hair Dresser, House Keeping...) and whether each joins the check-in queue.
export const employeeTypeService = {
  getTypes: ({ all = false } = {}) => api.get('/employee-types', { params: all ? { all: true } : {} }),
  createType: (data) => api.post('/employee-types', data),
  updateType: (id, data) => api.put(`/employee-types/${id}`, data),
  deleteType: (id) => api.delete(`/employee-types/${id}`),
}

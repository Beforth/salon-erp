import api from './api'

export const employeeIncentiveService = {
  list: (params) => api.get('/employee-incentives', { params }),

  getForEmployee: (employeeId, params) =>
    api.get(`/employee-incentives/${employeeId}`, { params }),



  disburse: (data) => api.post('/employee-incentives/disburse', data),
}

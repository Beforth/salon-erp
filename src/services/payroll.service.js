import api from './api'

export const payrollService = {
  getSettings: () => api.get('/payroll/settings'),
  saveSettings: (data) => api.put('/payroll/settings', data),
  listCycles: () => api.get('/payroll/cycles'),
  getCycle: (id) => api.get(`/payroll/cycles/${id}`),
  getEmployee: (id, employeeId) => api.get(`/payroll/cycles/${id}/employees/${employeeId}`),
  lateRules: (id, employeeId, dryRun) => api.post(`/payroll/cycles/${id}/employees/${employeeId}/late-rules`, { dry_run: dryRun }),
  punchDays: (id, employeeId, dryRun) => api.post(`/payroll/cycles/${id}/employees/${employeeId}/punch-days`, { dry_run: dryRun }),
  missedCheckouts: (id, employeeId, dryRun) => api.post(`/payroll/cycles/${id}/employees/${employeeId}/missed-checkouts`, { dry_run: dryRun }),
  saveAdvances: (id, employeeId, deductions) => api.put(`/payroll/cycles/${id}/employees/${employeeId}/advances`, { deductions }),
  saveWorkingHours: (id, employeeId, data) => api.put(`/payroll/cycles/${id}/employees/${employeeId}/working-hours`, data),
  saveAttendanceBonus: (id, employeeId, data) => api.put(`/payroll/cycles/${id}/employees/${employeeId}/attendance-bonus`, data),
  saveShortHours: (id, employeeId, short_hours) => api.put(`/payroll/cycles/${id}/employees/${employeeId}/short-hours`, { short_hours }),
  saveLateHours: (id, employeeId, late_hours) => api.put(`/payroll/cycles/${id}/employees/${employeeId}/late-hours`, { late_hours }),
  saveEntry: (id, employeeId, data) => api.put(`/payroll/cycles/${id}/employees/${employeeId}`, data),
  resetEntry: (id, employeeId) => api.delete(`/payroll/cycles/${id}/employees/${employeeId}`),
  createCycle: (data) => api.post('/payroll/cycles', data),
  updateCycle: (id, body) => api.put(`/payroll/cycles/${id}`, body),
  setCountedDays: (id, counted_days) => api.put(`/payroll/cycles/${id}/counted-days`, { counted_days }),
  deleteCycle: (id) => api.delete(`/payroll/cycles/${id}`),
}

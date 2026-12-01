import api from './api'

export const roleService = {
  getRoles: () => api.get('/roles'),

  getRole: (role) => api.get(`/roles/${role}`),

  updatePermissions: (role, permissions) => api.put(`/roles/${role}`, { permissions }),
}

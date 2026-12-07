import api from './api'

export const barcodeWastageService = {
  getWastage: (params) => api.get('/barcode-wastage', { params }),

  getGenerated: (productId) => api.get(`/barcode-wastage/generated/${productId}`),

  addWastage: (data) => api.post('/barcode-wastage', data),
}

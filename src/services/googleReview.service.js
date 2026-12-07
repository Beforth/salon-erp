import api from './api'

export const googleReviewService = {
  getReviews: (params) => api.get('/google-reviews', { params }),

  createReview: (data) => api.post('/google-reviews', data),
}

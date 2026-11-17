/**
 * All ClearTrack data calls (besides auth). Each function returns the JSON body.
 * Pages use these through TanStack Query (useQuery / useMutation).
 */
import api from './axios'

const get = (url, params) => api.get(url, { params }).then((r) => r.data)
const post = (url, body) => api.post(url, body).then((r) => r.data)
const patch = (url, body) => api.patch(url, body).then((r) => r.data)

/** Drops empty values so URLs stay clean: { q: '', page: 2 } → { page: 2 } */
export const cleanParams = (params = {}) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined))

// Shared
export const fetchOptions = () => get('/options/')

// Notifications
export const fetchNotifications = (params) => get('/notifications/', params)
export const markNotificationsRead = (body) => post('/notifications/read/', body)

// Student
export const fetchStudentSummary = () => get('/student/summary/')
export const fetchMyRequests = (params) => get('/student/requests/', cleanParams(params))
export const fetchMyRequest = (id) => get(`/student/requests/${id}/`)
export const createRequest = (body) => post('/student/requests/', body)
export const cancelRequest = (id, expected_status) => post(`/student/requests/${id}/cancel/`, { expected_status })
export const resubmitRequest = (id, body) => post(`/student/requests/${id}/resubmit/`, body)

// Registrar — requests
export const fetchDashboard = () => get('/registrar/dashboard/')
export const fetchAnalytics = (range) => get('/registrar/analytics/', { range })
export const quickSearch = (q) => get('/registrar/search/', { q })
export const fetchQueue = (params) => get('/registrar/requests/', cleanParams(params))
export const fetchRequest = (id) => get(`/registrar/requests/${id}/`)
export const transitionRequest = (id, body) => post(`/registrar/requests/${id}/transition/`, body)
export const updateItem = (id, itemId, body) => patch(`/registrar/requests/${id}/items/${itemId}/`, body)
export const fetchActivity = (params) => get('/registrar/activity/', cleanParams(params))

// Registrar — students
export const fetchStudents = (params) => get('/registrar/students/', cleanParams(params))
export const fetchStudentSummaryCounts = () => get('/registrar/students/summary/')
export const fetchStudent = (id) => get(`/registrar/students/${id}/`)
export const createStudent = (body) => post('/registrar/students/', body)
export const updateStudent = (id, body) => patch(`/registrar/students/${id}/`, body)
export const setStudentEnabled = (id, enabled) => post(`/registrar/students/${id}/${enabled ? 'enable' : 'disable'}/`)
export const sendStudentLink = (id) => post(`/registrar/students/${id}/send-link/`)
export function importStudents(file, { preview }) {
  const form = new FormData()
  form.append('file', file)
  return api
    .post('/registrar/students/import/', form, {
      params: preview ? { preview: 1 } : {},
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    })
    .then((r) => r.data)
}
export const fetchImports = (params) => get('/registrar/imports/', cleanParams(params))
export const fetchImport = (id) => get(`/registrar/imports/${id}/`)

/**
 * Downloads a CSV from an authenticated endpoint (a plain <a href> can't send our token).
 *   downloadFile('/registrar/requests/export.csv', { scope: 'history' }, 'history.csv')
 */
export async function downloadFile(url, params, fallbackName) {
  const response = await api.get(url, { params: cleanParams(params), responseType: 'blob', timeout: 60000 })
  const disposition = response.headers['content-disposition'] ?? ''
  const name = /filename="?([^"]+)"?/.exec(disposition)?.[1] ?? fallbackName
  const href = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = href
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
}

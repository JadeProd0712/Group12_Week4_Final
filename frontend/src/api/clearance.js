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

// Document types (registrar CRUD) + what students can request
export const fetchDocumentTypes = (params) => get('/registrar/document-types/', cleanParams(params))
export const fetchDocumentType = (id) => get(`/registrar/document-types/${id}/`)
export const createDocumentType = (body) => post('/registrar/document-types/', body)
export const updateDocumentType = (id, body) => patch(`/registrar/document-types/${id}/`, body)
export const deleteDocumentType = (id) => api.delete(`/registrar/document-types/${id}/`).then((r) => r.data)
export const documentTypeAction = (id, action) => post(`/registrar/document-types/${id}/${action}/`)
export const reorderDocumentTypes = (ids) => post('/registrar/document-types/reorder/', { ids })
export const fetchStudentDocumentTypes = (category) => get('/student/document-types/', { category })

/** Uploads one file for a "file" question; returns { id, name, size }. */
export function uploadStudentFile(file) {
  const form = new FormData()
  form.append('file', file)
  return api
    .post('/student/uploads/', form, { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 60000 })
    .then((r) => r.data)
}

/** Opens a private uploaded file in a new tab (needs our token, so it can't be a plain link). */
export async function openUpload(id, role) {
  const base = role === 'STUDENT' ? '/student/uploads' : '/registrar/uploads'
  const tab = window.open('', '_blank') // open first (inside the click) so pop-up blockers allow it
  const response = await api.get(`${base}/${id}/`, { responseType: 'blob', timeout: 60000 })
  const url = URL.createObjectURL(response.data)
  if (tab) tab.location.href = url
  else window.location.href = url
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

// Registrar — students
export const fetchStudents = (params) => get('/registrar/students/', cleanParams(params))
export const fetchStudentSummaryCounts = () => get('/registrar/students/summary/')
export const fetchStudent = (id) => get(`/registrar/students/${id}/`)
export const createStudent = (body) => post('/registrar/students/', body)
export const updateStudent = (id, body) => patch(`/registrar/students/${id}/`, body)
export const setStudentEnabled = (id, enabled) => post(`/registrar/students/${id}/${enabled ? 'enable' : 'disable'}/`)
export const sendStudentLink = (id) => post(`/registrar/students/${id}/send-link/`)
/** Registrar: a one-time temporary password for a student (shown once). */
export const issueTemporaryPassword = (id, currentPassword) => post(`/registrar/students/${id}/temporary-password/`, { current_password: currentPassword })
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
 * Downloads a file (CSV) from an authenticated endpoint. A plain <a href> can't send our
 * login token, so we fetch it as a "blob" (raw file bytes) and then make the browser save it.
 *   downloadFile('/registrar/requests/export.csv', { scope: 'history' }, 'history.csv')
 *
 * Works on localhost with no internet: the file is made by your own Django server.
 */
export async function downloadFile(url, params, fallbackName) {
  let response
  try {
    response = await api.get(url, { params: cleanParams(params), responseType: 'blob', timeout: 60000 })
  } catch (error) {
    // Error bodies also arrive as a blob; turn them back into JSON so the real reason can be shown.
    const data = error?.response?.data
    if (data instanceof Blob) {
      try {
        error.response.data = JSON.parse(await data.text())
      } catch {
        error.response.data = {}
      }
    }
    throw error
  }
  // filename from the server (needs CORS_EXPOSE_HEADERS = Content-Disposition), else the fallback
  const disposition = response.headers['content-disposition'] ?? ''
  const name = /filename="?([^";]+)"?/.exec(disposition)?.[1] ?? fallbackName
  const href = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = href
  link.download = name
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(href), 1000)
  return name
}

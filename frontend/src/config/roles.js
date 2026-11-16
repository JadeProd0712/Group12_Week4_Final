/** Where each role lands after logging in. Role names match the Django backend exactly. */
export const ROLE_HOME = {
  REGISTRAR: '/registrar',
  STUDENT: '/student',
}

export function homeFor(role) {
  return ROLE_HOME[role] ?? '/'
}

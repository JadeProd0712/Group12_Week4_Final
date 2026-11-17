/** Where each role lands after logging in. Role names match the Django backend exactly. */
export const ROLE_HOME = {
  REGISTRAR: '/registrar',
  STUDENT: '/student',
}

export function homeFor(role) {
  return ROLE_HOME[role] ?? '/'
}

/** Where to go after logging in (a temporary password must be replaced first). */
export function landingFor(user) {
  return user?.must_change_password ? '/change-password' : homeFor(user?.role)
}

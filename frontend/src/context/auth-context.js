import { createContext } from 'react'

/** Holds { user, status, login, logout }. Use it through the useAuth() hook. */
export const AuthContext = createContext(null)

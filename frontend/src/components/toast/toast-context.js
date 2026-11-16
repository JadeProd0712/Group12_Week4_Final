import { createContext } from 'react'

/** Holds the toast API ({ success, error, pending, info, update, dismiss }). Use useToast(). */
export const ToastContext = createContext(null)

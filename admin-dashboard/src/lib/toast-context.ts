import { createContext, useContext } from 'react'

export type ToastTone = 'success' | 'error' | 'info'

export interface Toast {
  id: string
  tone: ToastTone
  message: string
}

export interface ToastContextValue {
  /** Shows a toast. Returns the id, so a caller can dismiss it early. */
  show: (message: string, tone?: ToastTone) => string
  dismiss: (id: string) => void
}

export const ToastContext = createContext<ToastContextValue | null>(null)

/**
 * Split from ToastProvider.tsx so that file exports only components — a file
 * mixing the two breaks React Fast Refresh.
 */
export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) {
    throw new Error('useToast() must be called inside <ToastProvider>.')
  }
  return context
}

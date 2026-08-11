import { useCallback, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { CircleCheck, Info, TriangleAlert, X } from 'lucide-react'
import { ToastContext, type Toast, type ToastContextValue, type ToastTone } from '@/lib/toast-context'

const AUTO_DISMISS_MS = 4500

const TONE_STYLES: Record<ToastTone, { icon: typeof Info; classes: string }> = {
  success: { icon: CircleCheck, classes: 'border-teal/25 bg-white text-teal' },
  error: { icon: TriangleAlert, classes: 'border-clay/25 bg-white text-clay' },
  info: { icon: Info, classes: 'border-line bg-white text-ink' },
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  // Timers are kept in a ref so dismissing early can cancel the pending
  // auto-dismiss instead of leaving it to fire against a removed toast.
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.current.delete(id)
    }
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const show = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = crypto.randomUUID()
      setToasts((current) => [...current, { id, tone, message }])
      timers.current.set(
        id,
        setTimeout(() => dismiss(id), AUTO_DISMISS_MS),
      )
      return id
    },
    [dismiss],
  )

  const value = useMemo<ToastContextValue>(() => ({ show, dismiss }), [show, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* aria-live so a screen reader hears the confirmation it cannot see.
          Errors are assertive; a save confirmation should not interrupt. */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 p-4 sm:items-end sm:p-6"
        aria-live="polite"
      >
        {toasts.map(({ id, tone, message }) => {
          const { icon: Icon, classes } = TONE_STYLES[tone]
          return (
            <div
              key={id}
              role={tone === 'error' ? 'alert' : 'status'}
              className={`pointer-events-auto flex w-full max-w-sm items-start gap-2.5 rounded-xl border px-4 py-3 text-sm shadow-lift ${classes}`}
            >
              <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="flex-1 text-ink">{message}</span>
              <button
                type="button"
                onClick={() => dismiss(id)}
                className="-mr-1 grid size-6 shrink-0 place-items-center rounded-md text-muted transition hover:bg-paper hover:text-ink"
                aria-label="Dismiss"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

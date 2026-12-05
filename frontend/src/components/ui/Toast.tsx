'use client'

import React, { createContext, useCallback, useContext, useState } from 'react'
import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react'

export type ToastVariant = 'success' | 'error' | 'warning' | 'info'

export interface ToastItem {
  id: string
  variant: ToastVariant
  message: string
  countdownSeconds?: number
}

interface ToastContextValue {
  showToast: (message: string, variant?: ToastVariant, countdownSeconds?: number) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id))
  }, [])

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'info', countdownSeconds?: number) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      setToasts((prev) => [...prev, { id, variant, message, countdownSeconds }])

      if (countdownSeconds && countdownSeconds > 0) {
        let remaining = countdownSeconds
        const interval = window.setInterval(() => {
          remaining -= 1
          if (remaining <= 0) {
            window.clearInterval(interval)
            dismiss(id)
          } else {
            setToasts((prev) =>
              prev.map((item) =>
                item.id === id ? { ...item, countdownSeconds: remaining } : item
              )
            )
          }
        }, 1000)
      } else {
        window.setTimeout(() => dismiss(id), 4500)
      }
    },
    [dismiss]
  )

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2 px-2 sm:px-0"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="flex items-start gap-2.5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-surface)] px-4 py-3 text-sm text-[var(--text-primary)] shadow-[0_4px_12px_rgba(15,23,42,0.14)]"
          >
            {toast.variant === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
            ) : toast.variant === 'warning' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            ) : toast.variant === 'error' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand)]" />
            )}

            <div className="min-w-0 flex-1">
              <p>{toast.message}</p>
              {typeof toast.countdownSeconds === 'number' && (
                <p className="mt-0.5 font-mono text-xs text-[var(--text-muted)]">
                  Retry available in {toast.countdownSeconds}s
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext)
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return ctx
}

import { create } from 'zustand'

interface ToastState {
  message: string | null
  kind: 'info' | 'error'
  /** Knopf im Hinweis, z. B. „Rückgängig“ */
  action?: { label: string; run: () => void }
  show: (message: string, opts?: { kind?: 'info' | 'error'; action?: { label: string; run: () => void }; ms?: number }) => void
  hide: () => void
}

let timer: ReturnType<typeof setTimeout> | undefined

export const useToast = create<ToastState>((set) => ({
  message: null,
  kind: 'info',
  show: (message, { kind = 'info', action, ms = 3500 } = {}) => {
    clearTimeout(timer)
    set({ message, kind, action })
    timer = setTimeout(() => set({ message: null, action: undefined }), ms)
  },
  hide: () => {
    clearTimeout(timer)
    set({ message: null, action: undefined })
  },
}))

export const toast = (message: string, kind?: 'info' | 'error') => useToast.getState().show(message, { kind })

/** Nach dem Löschen: 5 Sekunden „Rückgängig“ anbieten statt vorher nachzufragen */
export const toastUndo = (message: string, undo: () => Promise<unknown>) =>
  useToast.getState().show(message, {
    ms: 5000,
    action: {
      label: 'Rückgängig',
      run: () => {
        undo().then(
          () => toast('Wiederhergestellt'),
          () => toast('Wiederherstellen fehlgeschlagen', 'error'),
        )
      },
    },
  })

export function ToastHost() {
  const { message, kind, action, hide } = useToast()
  if (!message) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4" role="status">
      <div className={`flex max-w-sm items-center rounded-xl text-sm font-medium shadow-lg ${kind === 'error' ? 'bg-warn text-bg' : 'bg-text text-bg'}`}>
        <span className="px-4 py-3">{message}</span>
        {action && (
          <button
            onClick={() => {
              hide()
              action.run()
            }}
            className="pointer-events-auto h-12 shrink-0 border-l border-bg/15 px-4 font-bold text-blue-700"
          >
            {action.label}
          </button>
        )}
      </div>
    </div>
  )
}

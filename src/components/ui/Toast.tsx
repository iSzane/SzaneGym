import { create } from 'zustand'

interface ToastState {
  message: string | null
  kind: 'info' | 'error'
  show: (message: string, kind?: 'info' | 'error') => void
}

let timer: ReturnType<typeof setTimeout> | undefined

export const useToast = create<ToastState>((set) => ({
  message: null,
  kind: 'info',
  show: (message, kind = 'info') => {
    clearTimeout(timer)
    set({ message, kind })
    timer = setTimeout(() => set({ message: null }), 3500)
  },
}))

export const toast = (message: string, kind?: 'info' | 'error') => useToast.getState().show(message, kind)

export function ToastHost() {
  const { message, kind } = useToast()
  if (!message) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-[60] flex justify-center px-4" role="status">
      <div
        className={`max-w-sm rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${
          kind === 'error' ? 'bg-warn text-bg' : 'bg-text text-bg'
        }`}
      >
        {message}
      </div>
    </div>
  )
}

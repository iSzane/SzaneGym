import { useEffect, useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'

interface Props {
  open: boolean
  title: string
  initial: string
  placeholder?: string
  confirmLabel: string
  maxLength?: number
  /** Leere Eingabe erlauben (z. B. „zurück auf automatisch“) */
  allowEmpty?: boolean
  hint?: string
  onClose: () => void
  onSave: (name: string) => void | Promise<void>
}

export function NameSheet({ open, title, initial, placeholder, confirmLabel, maxLength = 80, allowEmpty = false, hint, onClose, onSave }: Props) {
  const [value, setValue] = useState(initial)
  useEffect(() => {
    if (open) setValue(initial)
  }, [open, initial])

  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (!allowEmpty && !value.trim()) return
          await onSave(value.trim())
          onClose()
        }}
      >
        <input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={placeholder}
          maxLength={maxLength}
          className="mb-4 h-14 w-full rounded-xl bg-surface-2 px-4 text-base outline-none"
        />
        {hint && <p className="-mt-2 mb-4 px-1 text-xs text-muted">{hint}</p>}
        <button type="submit" disabled={!allowEmpty && !value.trim()} className="h-14 w-full rounded-2xl bg-accent font-semibold text-bg disabled:opacity-40">
          {confirmLabel}
        </button>
      </form>
    </Sheet>
  )
}

import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useBackClose } from '@/platform/backButton'

interface Props {
  open: boolean
  onClose: () => void
  title?: string
  /** Klein unter dem Titel, z. B. die Ausführung einer Übung */
  subtitle?: string
  children: ReactNode
}

/** Bottom Sheet – Inhalte im Daumenbereich, schließt per Tap auf den Hintergrund. */
export function Sheet({ open, onClose, title, subtitle, children }: Props) {
  // Android-Zurück-Taste schließt das Sheet, statt die Seite zu verlassen
  useBackClose(open, onClose)
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button className="absolute inset-0 bg-black/60" aria-label="Schließen" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={subtitle ? `${title} (${subtitle})` : title}
        className="pb-safe relative max-h-[90%] w-full max-w-lg overflow-y-auto rounded-t-3xl border-t border-border bg-surface"
      >
        <div className="sticky top-0 z-10 flex items-center gap-2 bg-surface px-5 pt-4 pb-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-bold">{title}</h2>
            {subtitle && <p className="text-xs text-muted">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="-mr-2 flex size-11 items-center justify-center text-muted" aria-label="Schließen">
            <X className="size-6" />
          </button>
        </div>
        <div className="px-5 pb-5">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

interface ConfirmProps {
  open: boolean
  title: string
  text: string
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmSheet({ open, title, text, confirmLabel, danger, onConfirm, onClose }: ConfirmProps) {
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <p className="mb-5 text-muted">{text}</p>
      <div className="flex gap-3">
        <button className="h-14 flex-1 rounded-2xl border border-border bg-surface-2 font-semibold" onClick={onClose}>
          Abbrechen
        </button>
        <button
          className={`h-14 flex-1 rounded-2xl font-semibold text-bg ${danger ? 'bg-warn' : 'bg-accent'}`}
          onClick={() => {
            onConfirm()
            onClose()
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  )
}

/** Eintrag in einem Aktionsmenü (Sheet) */
export function SheetAction({
  icon: Icon,
  label,
  onClick,
  danger,
  iconClassName = '',
}: {
  icon: React.ComponentType<{ className?: string }>
  label: string
  onClick: () => void
  danger?: boolean
  /** Farbe nur fürs Symbol, z. B. 'text-accent' */
  iconClassName?: string
}) {
  return (
    <button
      onClick={onClick}
      className={`flex h-14 w-full items-center gap-4 rounded-xl px-2 text-left active:bg-surface-2 ${danger ? 'text-danger' : ''}`}
    >
      <Icon className={`size-6 shrink-0 ${iconClassName}`} />
      <span className="font-medium">{label}</span>
    </button>
  )
}

import { Download, Share2 } from 'lucide-react'
import { retryPendingShare, usePendingShare } from '@/platform/share'
import { Sheet } from './Sheet'

/** Fenster „Datei ist bereit“, wenn der Browser das Teilen abgelehnt hat (vor allem iPhone) */
export function ShareRetryHost() {
  const pending = usePendingShare((s) => s.pending)
  return (
    <Sheet open={!!pending} onClose={() => void retryPendingShare('cancel')} title={`${pending?.title ?? 'Datei'} ist bereit`}>
      <p className="mb-4 text-muted">
        Tippe auf „Teilen“ und wähle z. B. „In Dateien sichern“, iCloud oder WhatsApp. Klappt das nicht, lade die Datei herunter.
      </p>
      <button
        onClick={() => void retryPendingShare('share')}
        className="mb-2 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-accent text-base font-bold text-bg"
      >
        <Share2 className="size-5" /> Teilen
      </button>
      <button onClick={() => void retryPendingShare('download')} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-accent">
        <Download className="size-5" /> Herunterladen
      </button>
    </Sheet>
  )
}

import { Download, House, RotateCw } from 'lucide-react'
import { useRouteError } from 'react-router'
import { ShareRetryHost } from '@/components/ui/ShareRetryHost'
import { ToastHost } from '@/components/ui/Toast'
import { createBackup } from '@/features/settings/backupAction'
import { UpdatePrompt } from './UpdatePrompt'

/**
 * Fehlerseite statt leerer bzw. englischer Standardseite. Braucht weder Router noch Layout, damit sie auch erscheint,
 * wenn schon der Start scheitert. Wichtig: Backup und App-Update bleiben von hier aus erreichbar.
 */
export function ErrorScreen({ error, startup = false }: { error: unknown; startup?: boolean }) {
  const detail = error instanceof Error ? `${error.name}: ${error.message}` : String(error)
  return (
    <div className="flex h-full flex-col">
      <main className="pt-safe pb-safe flex-1 overflow-y-auto" role="alert">
        <div className="mx-auto max-w-lg px-5 py-10">
          <h1 className="mb-2 text-2xl font-bold">{startup ? 'Die App konnte nicht starten' : 'Da ist etwas schiefgelaufen'}</h1>
          <p className="mb-6 text-muted">
            Deine gespeicherten Daten wurden dadurch nicht gelöscht. Lade die App neu. Hilft das nicht, sichere ein Backup und lösche die App nicht – sonst sind die Daten weg.
          </p>
          <button onClick={() => window.location.reload()} className="mb-2 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-accent font-bold text-bg">
            <RotateCw className="size-5" /> Neu laden
          </button>
          {!startup && (
            <button onClick={() => window.location.assign(import.meta.env.BASE_URL)} className="mb-2 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-surface-2 font-semibold">
              <House className="size-5" /> Zur Startseite
            </button>
          )}
          <button onClick={() => void createBackup()} className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-surface-2 font-semibold">
            <Download className="size-5" /> Backup sichern
          </button>
          <p className="mt-6 text-xs break-words text-muted">Technische Angabe: {detail}</p>
        </div>
      </main>
      <ToastHost />
      <ShareRetryHost />
      <UpdatePrompt />
    </div>
  )
}

/** Fehler beim Anzeigen einer Seite (errorElement des Routers) */
export function RouteErrorScreen() {
  return <ErrorScreen error={useRouteError()} />
}

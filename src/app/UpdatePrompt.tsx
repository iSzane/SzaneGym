import { useRegisterSW } from 'virtual:pwa-register/react'
import { isNative } from '@/platform'

/**
 * Service Worker nur in der Web-App (iPhone) registrieren – die Android-App bringt ihre Dateien selbst mit.
 * Zeigt einen Hinweis, sobald eine neue Version geladen wurde (KONZEPT.md Kap. 9.3).
 */
export function UpdatePrompt() {
  if (isNative()) return null
  return <WebUpdatePrompt />
}

function WebUpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!needRefresh) return null

  return (
    <div className="mx-3 mb-2 flex items-center gap-3 rounded-xl border border-suggest/40 bg-surface-2 p-3 text-sm">
      <span className="flex-1">Neue Version verfügbar.</span>
      <button className="rounded-lg px-3 py-2 text-muted" onClick={() => setNeedRefresh(false)}>
        Später
      </button>
      <button
        className="rounded-lg bg-suggest px-3 py-2 font-semibold text-bg"
        onClick={() => void updateServiceWorker(true)}
      >
        Neu laden
      </button>
    </div>
  )
}

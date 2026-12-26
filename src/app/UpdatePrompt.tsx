import { useEffect, useState } from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { isNative } from '@/platform'

/** So oft wird beim Zurückkehren in die App höchstens nach einer neuen Version gesucht */
const CHECK_EVERY_MS = 15 * 60_000

/**
 * Service Worker nur in der Web-App (iPhone) registrieren – die Android-App bringt ihre Dateien selbst mit.
 * Zeigt einen Hinweis, sobald eine neue Version geladen wurde (KONZEPT.md Kap. 9.3).
 */
export function UpdatePrompt() {
  if (isNative()) return null
  return <WebUpdatePrompt />
}

/**
 * Das iPhone hält die App oft tagelang im Hintergrund offen; von selbst sucht der Browser nur beim Neustart nach
 * Updates. Deshalb zusätzlich beim Zurückkehren nachsehen.
 */
export function useUpdateCheck(registration: Pick<ServiceWorkerRegistration, 'update'> | undefined) {
  useEffect(() => {
    if (!registration) return
    let last = Date.now()
    const check = () => {
      if (document.visibilityState !== 'visible' || Date.now() - last < CHECK_EVERY_MS) return
      last = Date.now()
      // Ohne Netz schlägt das fehl – beim nächsten Zurückkehren wird wieder gesucht
      registration.update().catch(() => {})
    }
    document.addEventListener('visibilitychange', check)
    return () => document.removeEventListener('visibilitychange', check)
  }, [registration])
}

function WebUpdatePrompt() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration>()
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({ onRegisteredSW: (_url, r) => setRegistration(r) })
  useUpdateCheck(registration)

  if (!needRefresh) return null

  return (
    <div className="mx-3 mb-2 flex items-center gap-3 rounded-xl border border-suggest/40 bg-surface-2 p-3 text-sm">
      <span className="flex-1">Neue Version verfügbar.</span>
      <button className="h-11 rounded-lg px-3 text-muted" onClick={() => setNeedRefresh(false)}>
        Später
      </button>
      <button className="h-11 rounded-lg bg-suggest px-3 font-semibold text-bg" onClick={() => void updateServiceWorker(true)}>
        Neu laden
      </button>
    </div>
  )
}

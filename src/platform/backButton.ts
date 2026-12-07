// Android-Zurück-Taste – KONZEPT: „Zurück“ geht einen Schritt zurück, statt die App zu schließen.
import { App } from '@capacitor/app'
import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { isNative, platformKind } from './index'

/**
 * Stapel von „Schließen“-Aktionen offener Overlays (Sheets, Dialoge).
 * Die Zurück-Taste schließt zuerst das oberste Overlay, erst danach wird navigiert.
 */
const overlayStack: { close: () => void }[] = []

/** Solange `active`, schließt die Zurück-Taste dieses Overlay (z. B. ein Bottom Sheet). */
export function useBackClose(active: boolean, close: () => void): void {
  const closeRef = useRef(close)
  closeRef.current = close
  useEffect(() => {
    if (!active) return
    const entry = { close: () => closeRef.current() }
    overlayStack.push(entry)
    return () => {
      const i = overlayStack.lastIndexOf(entry)
      if (i >= 0) overlayStack.splice(i, 1)
    }
  }, [active])
}

/** Hauptseiten der Tab-Leiste */
const ROOT_TABS = ['/', '/history', '/plans', '/muscles', '/progress']

/** Wohin „Zurück“ führt, wenn es in der App keinen vorherigen Eintrag gibt (z. B. nach einem Deep Link). */
export function fallbackParent(pathname: string): string | null {
  if (pathname === '/') return null
  if (ROOT_TABS.includes(pathname)) return '/'
  if (pathname.startsWith('/history/')) return '/history'
  if (pathname.startsWith('/workout/')) return '/workout'
  if (/^\/exercises\/[^/]+\/edit$/.test(pathname)) return '/exercises'
  // /plans/:id/days/:day → Plan (es gibt keine Seite /plans/:id/days)
  const day = /^(\/plans\/[^/]+)\/days\/[^/]+$/.exec(pathname)
  if (day) return day[1]!
  const parent = pathname.replace(/\/[^/]+$/, '')
  return parent || '/'
}

/** Gibt es innerhalb der App einen vorherigen Eintrag? (React Router zählt ihn in history.state.idx) */
export function canGoBack(): boolean {
  return ((window.history.state as { idx?: number } | null)?.idx ?? 0) > 0
}

/** Einmal im App-Layout einbinden: verbindet die Android-Zurück-Taste mit Overlays und Router. */
export function useAndroidBackButton(): void {
  const navigate = useNavigate()
  const location = useLocation()
  const pathRef = useRef(location.pathname)
  pathRef.current = location.pathname

  useEffect(() => {
    if (!isNative() || platformKind() !== 'android') return
    const handle = App.addListener('backButton', () => {
      // 1. Offenes Sheet/Dialog schließen
      const overlay = overlayStack[overlayStack.length - 1]
      if (overlay) {
        overlay.close()
        return
      }
      const path = pathRef.current
      // 2. Auf der Startseite die App nur in den Hintergrund schicken
      //    (minimieren statt beenden – ein laufendes Training und der Pausentimer bleiben erhalten)
      if (path === '/') {
        void App.minimizeApp()
        return
      }
      // 3. Sonst einen Schritt zurück – gibt es keinen (App frisch geöffnet, Tab gewechselt), zur übergeordneten Seite
      if (canGoBack()) navigate(-1)
      else navigate(fallbackParent(path) ?? '/', { replace: true })
    })
    return () => {
      void handle.then((h) => h.remove())
    }
  }, [navigate])
}

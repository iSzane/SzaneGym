import { Capacitor } from '@capacitor/core'

/**
 * Plattform-Weiche – einziger Ort, der wissen darf, ob wir als Android-App oder als Web-App laufen.
 * Weitere Services (Benachrichtigung, Teilen, Wake Lock, Haptik) kommen in Phase 1/2 hierher.
 */
export const isNative = (): boolean => Capacitor.isNativePlatform()

export type PlatformKind = 'android' | 'ios-web' | 'web'

export function platformKind(): PlatformKind {
  if (Capacitor.getPlatform() === 'android') return 'android'
  const ua = navigator.userAgent
  const isIos = /iPhone|iPad|iPod/.test(ua) || (ua.includes('Mac') && navigator.maxTouchPoints > 1)
  return isIos ? 'ios-web' : 'web'
}

/** Läuft die Web-App als installierte App vom Homescreen? */
export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/**
 * Bittet den Browser, die Daten nicht automatisch zu löschen (wichtig auf dem iPhone, KONZEPT.md Kap. 9.3).
 * Gibt zurück, ob der Speicher dauerhaft ist.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (isNative()) return true
  if (!navigator.storage?.persist) return false
  if (await navigator.storage.persisted()) return true
  return navigator.storage.persist()
}

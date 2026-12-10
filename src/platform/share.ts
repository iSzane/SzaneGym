/**
 * ShareService – KONZEPT.md Kap. 5.4.
 * Android (Capacitor): natives Teilen-Menü mit echter Datei.
 * Web/iPhone: Web Share API, Fallback Zwischenablage bzw. Download.
 *
 * Wichtig fürs iPhone: navigator.share() muss direkt im Klick-Handler aufgerufen werden
 * (kein vorheriges await auf langsame Dinge) – deshalb Inhalte vorher fertig berechnen.
 */
import { Clipboard } from '@capacitor/clipboard'
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import { Share } from '@capacitor/share'
import { create } from 'zustand'
import { isNative } from './index'

export type ShareResult = 'shared' | 'copied' | 'downloaded' | 'cancelled'

/**
 * Datei, deren Teilen der Browser abgelehnt hat (iPhone: zu lange seit dem Tippen, z. B. weil das Backup
 * erst zusammengebaut werden musste). Die fertige Datei wartet hier; ShareRetryHost bietet „Teilen“
 * (neues Tippen = frische Geste) und „Herunterladen“ an.
 */
export interface PendingShare {
  file: File
  title: string
  resolve: (result: ShareResult) => void
}
export const usePendingShare = create<{ pending: PendingShare | null }>(() => ({ pending: null }))

/** Web: teilen; scheitert es (außer durch Abbrechen), wartet die Datei auf ein erneutes Tippen */
async function shareWebFile(file: File, title: string): Promise<ShareResult> {
  try {
    return await guard(() => navigator.share({ files: [file], title }))
  } catch {
    usePendingShare.getState().pending?.resolve('cancelled')
    return new Promise((resolve) => usePendingShare.setState({ pending: { file, title, resolve } }))
  }
}

/** Aus dem Bereit-Fenster heraus: erneut teilen (frische Geste) bzw. herunterladen */
export async function retryPendingShare(action: 'share' | 'download' | 'cancel'): Promise<void> {
  const p = usePendingShare.getState().pending
  if (!p) return
  usePendingShare.setState({ pending: null })
  if (action === 'cancel') return p.resolve('cancelled')
  if (action === 'share') {
    try {
      return p.resolve(await guard(() => navigator.share({ files: [p.file], title: p.title })))
    } catch {
      // Teilen geht gar nicht → wenigstens herunterladen
    }
  }
  downloadBlob(p.file, p.file.name)
  p.resolve('downloaded')
}

export async function shareFile(fileName: string, content: string, title: string): Promise<ShareResult> {
  if (isNative()) {
    const { uri } = await Filesystem.writeFile({ path: fileName, data: content, directory: Directory.Cache, encoding: Encoding.UTF8 })
    return guard(() => Share.share({ title, files: [uri], dialogTitle: title }))
  }

  // Manche Browser erlauben nur bestimmte Dateitypen – erst die eigene Endung, dann .txt versuchen
  const candidates = [
    new File([content], fileName, { type: 'application/octet-stream' }),
    new File([content], `${fileName}.txt`, { type: 'text/plain' }),
  ]
  const file = candidates.find((f) => navigator.canShare?.({ files: [f] }))
  if (file) return shareWebFile(file, title)

  downloadBlob(new Blob([content], { type: 'application/octet-stream' }), fileName)
  return 'downloaded'
}

/** Binärdatei (z. B. PDF) teilen – Android: Teilen-Menü, Web: Web Share API, sonst Download */
export async function shareBytes(fileName: string, bytes: Uint8Array, mime: string, title: string): Promise<ShareResult> {
  if (isNative()) {
    let bin = ''
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    const { uri } = await Filesystem.writeFile({ path: fileName, data: btoa(bin), directory: Directory.Cache })
    return guard(() => Share.share({ title, files: [uri], dialogTitle: title }))
  }
  const file = new File([bytes as BlobPart], fileName, { type: mime })
  if (navigator.canShare?.({ files: [file] })) return shareWebFile(file, title)
  downloadBlob(file, fileName)
  return 'downloaded'
}

export async function shareText(text: string, title: string): Promise<ShareResult> {
  if (isNative()) return guard(() => Share.share({ text, dialogTitle: title }))
  if (navigator.share && navigator.canShare?.({ text }) !== false) return guard(() => navigator.share({ text }))
  await copyText(text)
  return 'copied'
}

export async function copyText(text: string): Promise<void> {
  if (isNative()) {
    await Clipboard.write({ string: text })
    return
  }
  await navigator.clipboard.writeText(text)
}

/** Liest Text aus der Zwischenablage (null, wenn nicht erlaubt/leer). */
export async function readClipboardText(): Promise<string | null> {
  try {
    if (isNative()) {
      const { value } = await Clipboard.read()
      return value || null
    }
    return (await navigator.clipboard.readText()) || null
  } catch {
    return null
  }
}

function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

async function guard(fn: () => Promise<unknown>): Promise<ShareResult> {
  try {
    await fn()
    return 'shared'
  } catch (err) {
    const msg = err instanceof Error ? `${err.name} ${err.message}` : String(err)
    if (/abort|cancel/i.test(msg)) return 'cancelled'
    throw err
  }
}

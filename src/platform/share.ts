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
import { isNative } from './index'

export type ShareResult = 'shared' | 'copied' | 'downloaded' | 'cancelled'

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
  if (file) return guard(() => navigator.share({ files: [file], title }))

  downloadFile(fileName, content)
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
  if (navigator.canShare?.({ files: [file] })) return guard(() => navigator.share({ files: [file], title }))
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), { href: url, download: fileName })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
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

function downloadFile(fileName: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'application/octet-stream' }))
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

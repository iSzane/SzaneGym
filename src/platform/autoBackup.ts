/**
 * Automatische Sicherung (nur Android-App): alle 7 Tage eine Backup-Datei in den öffentlichen Ordner
 * „Dokumente/SzaneGym“. Dort überlebt sie auch eine Deinstallation der App; die letzten 4 bleiben liegen.
 * Die iPhone-Web-App kann keine Dateien unbemerkt ablegen – dort erinnert die Startseite ans Sichern.
 */
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem'
import type { SzaneGymDB } from '@/db/db'
import { db as defaultDb } from '@/db/db'
import { getSettings, setSetting } from '@/db/settings'
import { BACKUP_FILE_EXTENSION, exportBackup } from '@/domain/backup'
import { isNative } from './index'

export const AUTO_BACKUP_DIR = 'SzaneGym'
export const AUTO_BACKUP_INTERVAL_MS = 7 * 86_400_000
const AUTO_PREFIX = 'szanegym-auto-'
const KEEP = 4

/** Dateisystem-Teil, den die Sicherung braucht (in Tests ersetzbar) */
export interface BackupFs {
  writeFile(o: { path: string; data: string; directory: Directory; encoding: Encoding; recursive: boolean }): Promise<unknown>
  readdir(o: { path: string; directory: Directory }): Promise<{ files: { name: string }[] }>
  deleteFile(o: { path: string; directory: Directory }): Promise<void>
}

const day = (t: number) => {
  const d = new Date(t)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

async function writeBackup(name: string, db: SzaneGymDB, fs: BackupFs): Promise<string> {
  const file = await exportBackup(db)
  const path = `${AUTO_BACKUP_DIR}/${name}`
  await fs.writeFile({ path, data: JSON.stringify(file), directory: Directory.Documents, encoding: Encoding.UTF8, recursive: true })
  return path
}

export type AutoBackupResult = 'saved' | 'not-due' | 'unsupported' | 'failed'

/** Legt eine Sicherung an, wenn die letzte mindestens 7 Tage her ist (und es Trainings gibt). Wirft nie. */
export async function runAutoBackupIfDue(
  db: SzaneGymDB = defaultDb,
  { now = Date.now(), native = isNative(), fs = Filesystem as BackupFs } = {},
): Promise<AutoBackupResult> {
  if (!native) return 'unsupported'
  try {
    const settings = await getSettings(db)
    if (now - (settings.lastAutoBackupAt ?? 0) < AUTO_BACKUP_INTERVAL_MS) return 'not-due'
    if ((await db.workouts.filter((w) => !!w.endedAt).count()) === 0) return 'not-due'

    await writeBackup(`${AUTO_PREFIX}${day(now)}${BACKUP_FILE_EXTENSION}`, db, fs)
    await setSetting('lastAutoBackupAt', now, db)
    await setSetting('autoBackupError', undefined, db)

    // Nur die letzten 4 automatischen Sicherungen behalten (Sicherungen vor dem Einspielen bleiben)
    const { files } = await fs.readdir({ path: AUTO_BACKUP_DIR, directory: Directory.Documents })
    const autos = files.map((f) => f.name).filter((n) => n.startsWith(AUTO_PREFIX)).sort()
    for (const name of autos.slice(0, Math.max(0, autos.length - KEEP))) {
      await fs.deleteFile({ path: `${AUTO_BACKUP_DIR}/${name}`, directory: Directory.Documents }).catch(() => {})
    }
    return 'saved'
  } catch (err) {
    console.error('Automatische Sicherung fehlgeschlagen', err)
    await setSetting('autoBackupError', err instanceof Error ? err.message : String(err), db).catch(() => {})
    return 'failed'
  }
}

/** Android: Stand vor dem Einspielen eines Backups sichern, damit ein Versehen rückgängig zu machen ist. */
export async function saveBeforeRestore(
  db: SzaneGymDB = defaultDb,
  { now = Date.now(), native = isNative(), fs = Filesystem as BackupFs } = {},
): Promise<string | undefined> {
  if (!native) return undefined
  const stamp = new Date(now).toTimeString().slice(0, 5).replace(':', '')
  return writeBackup(`szanegym-vor-einspielen-${day(now)}-${stamp}${BACKUP_FILE_EXTENSION}`, db, fs)
}

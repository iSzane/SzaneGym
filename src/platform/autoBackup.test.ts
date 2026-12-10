import { describe, expect, it } from 'vitest'
import { getSettings } from '@/db/settings'
import type { Workout } from '@/db/types'
import { parseBackup } from '@/domain/backup'
import { freshDb } from '@/test/testDb'
import { runAutoBackupIfDue, saveBeforeRestore, type BackupFs } from './autoBackup'

const DAY = 86_400_000
const T0 = new Date(2026, 11, 10, 12, 0).getTime()

/** Dateisystem im Speicher */
function memFs(fail = false) {
  const files = new Map<string, string>()
  const fs: BackupFs = {
    async writeFile({ path, data }) {
      if (fail) throw new Error('Kein Speicherplatz')
      files.set(path, data)
    },
    async readdir({ path }) {
      return { files: [...files.keys()].filter((k) => k.startsWith(path + '/')).map((k) => ({ name: k.slice(path.length + 1) })) }
    },
    async deleteFile({ path }) {
      files.delete(path)
    },
  }
  return { fs, files }
}

async function dbWithWorkout() {
  const db = await freshDb()
  await db.workouts.add({ id: 'w1', name: 'A Tag', startedAt: T0 - DAY, endedAt: T0 - DAY + 3_600_000 } as Workout)
  return db
}

describe('Automatische Sicherung (Android)', () => {
  it('schreibt beim ersten Mal und dann erst wieder nach 7 Tagen', async () => {
    const db = await dbWithWorkout()
    const { fs, files } = memFs()
    expect(await runAutoBackupIfDue(db, { now: T0, native: true, fs })).toBe('saved')
    expect([...files.keys()]).toEqual(['SzaneGym/szanegym-auto-2026-12-10.szanegym-backup'])
    expect(parseBackup(files.get('SzaneGym/szanegym-auto-2026-12-10.szanegym-backup')!).data.workouts).toHaveLength(1)
    expect((await getSettings(db)).lastAutoBackupAt).toBe(T0)

    expect(await runAutoBackupIfDue(db, { now: T0 + 6 * DAY, native: true, fs })).toBe('not-due')
    expect(await runAutoBackupIfDue(db, { now: T0 + 7 * DAY, native: true, fs })).toBe('saved')
    expect(files.size).toBe(2)
  })

  it('behält nur die letzten 4 automatischen Sicherungen, Sicherungen vor dem Einspielen bleiben', async () => {
    const db = await dbWithWorkout()
    const { fs, files } = memFs()
    await saveBeforeRestore(db, { now: T0, native: true, fs })
    for (let i = 0; i < 6; i++) await runAutoBackupIfDue(db, { now: T0 + i * 7 * DAY, native: true, fs })
    const names = [...files.keys()].sort()
    expect(names.filter((n) => n.includes('auto'))).toEqual([
      'SzaneGym/szanegym-auto-2026-12-24.szanegym-backup',
      'SzaneGym/szanegym-auto-2026-12-31.szanegym-backup',
      'SzaneGym/szanegym-auto-2027-01-07.szanegym-backup',
      'SzaneGym/szanegym-auto-2027-01-14.szanegym-backup',
    ])
    expect(names.filter((n) => n.includes('vor-einspielen'))).toEqual(['SzaneGym/szanegym-vor-einspielen-2026-12-10-1200.szanegym-backup'])
  })

  it('nichts zu sichern, Web-App oder Fehler: kein Absturz, Fehler wird gemerkt und beim nächsten Erfolg gelöscht', async () => {
    const empty = await freshDb()
    expect(await runAutoBackupIfDue(empty, { now: T0, native: true, fs: memFs().fs })).toBe('not-due')

    const db = await dbWithWorkout()
    expect(await runAutoBackupIfDue(db, { now: T0, native: false, fs: memFs().fs })).toBe('unsupported')
    expect(await saveBeforeRestore(db, { now: T0, native: false, fs: memFs().fs })).toBeUndefined()

    expect(await runAutoBackupIfDue(db, { now: T0, native: true, fs: memFs(true).fs })).toBe('failed')
    expect((await getSettings(db)).autoBackupError).toBe('Kein Speicherplatz')
    expect((await getSettings(db)).lastAutoBackupAt).toBeUndefined()

    expect(await runAutoBackupIfDue(db, { now: T0 + DAY, native: true, fs: memFs().fs })).toBe('saved')
    expect((await getSettings(db)).autoBackupError).toBeUndefined()
  })
})

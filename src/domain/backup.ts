// Vollständiges Backup – KONZEPT.md Kap. 3.1 G. Ohne Server ist das die einzige Sicherung der Daten.
import { z } from 'zod'
import type { SzaneGymDB } from '@/db/db'
import { db as defaultDb } from '@/db/db'
import { ensureSeed } from '@/db/seed'
import { setSetting } from '@/db/settings'

export const BACKUP_FORMAT = 'szanegym.backup'
export const BACKUP_FILE_EXTENSION = '.szanegym-backup'

const rows = z.array(z.object({ id: z.string() }).loose())

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.literal(1),
  exportedAt: z.number(),
  data: z.object({
    exercises: rows,
    plans: rows,
    planDays: rows,
    planExercises: rows,
    workouts: rows,
    workoutExercises: rows,
    workoutSets: rows,
    personalRecords: rows,
    settings: z.array(z.object({ key: z.string(), value: z.unknown() })),
    // Ab Körperdaten-Feature; ältere Backups haben das Feld nicht
    bodyEntries: rows.default([]),
    // Ab Gerätekatalog; fehlt es, bleiben die Geräte beim Wiederherstellen unverändert
    machines: rows.optional(),
    cardioSessions: rows.optional(),
  }),
})

export type BackupFile = z.infer<typeof backupSchema>

export class BackupError extends Error {}

export interface BackupCounts {
  workouts: number
  plans: number
  customExercises: number
}

/** Alle Nutzerdaten. Eingebaute Übungen werden nicht gesichert – sie kommen aus der App selbst. */
export async function exportBackup(db: SzaneGymDB = defaultDb): Promise<BackupFile> {
  const [exercises, plans, planDays, planExercises, workouts, workoutExercises, workoutSets, personalRecords, settings, bodyEntries, machines, cardioSessions] =
    await Promise.all([
      db.exercises.filter((e) => e.isCustom).toArray(),
      db.plans.toArray(),
      db.planDays.toArray(),
      db.planExercises.toArray(),
      db.workouts.toArray(),
      db.workoutExercises.toArray(),
      db.workoutSets.toArray(),
      db.personalRecords.toArray(),
      db.settings.filter((s) => s.key !== 'seedVersion').toArray(),
      db.bodyEntries.toArray(),
      db.machines.toArray(),
      db.cardioSessions.toArray(),
    ])
  return {
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: Date.now(),
    data: { exercises, plans, planDays, planExercises, workouts, workoutExercises, workoutSets, personalRecords, settings, bodyEntries, machines, cardioSessions },
  } as unknown as BackupFile
}

export function backupFileName(at = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `szanegym-backup-${at.getFullYear()}-${p(at.getMonth() + 1)}-${p(at.getDate())}${BACKUP_FILE_EXTENSION}`
}

export function parseBackup(text: string): BackupFile {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new BackupError('Das ist keine gültige Backup-Datei.')
  }
  const head = json as { format?: unknown; version?: unknown }
  if (head?.format !== BACKUP_FORMAT) throw new BackupError('Das ist keine SzaneGym-Backup-Datei.')
  if (typeof head.version === 'number' && head.version > 1) {
    throw new BackupError('Dieses Backup stammt aus einer neueren App-Version. Bitte aktualisiere die App.')
  }
  const result = backupSchema.safeParse(json)
  if (!result.success) throw new BackupError('Die Backup-Datei ist beschädigt oder unvollständig.')
  return result.data
}

export function backupCounts(file: BackupFile): BackupCounts {
  return {
    workouts: file.data.workouts.filter((w) => (w as { endedAt?: number }).endedAt).length,
    plans: file.data.plans.length,
    customExercises: file.data.exercises.length,
  }
}

/** Ersetzt ALLE aktuellen Daten durch das Backup (in einer Transaktion – bei Fehler bleibt alles wie vorher). */
export async function restoreBackup(file: BackupFile, db: SzaneGymDB = defaultDb): Promise<void> {
  const d = file.data
  await db.transaction(
    'rw',
    [db.exercises, db.plans, db.planDays, db.planExercises, db.workouts, db.workoutExercises, db.workoutSets, db.personalRecords, db.settings, db.bodyEntries, db.machines, db.cardioSessions],
    async () => {
      await Promise.all([
        db.exercises.clear(),
        db.plans.clear(),
        db.planDays.clear(),
        db.planExercises.clear(),
        db.workouts.clear(),
        db.workoutExercises.clear(),
        db.workoutSets.clear(),
        db.personalRecords.clear(),
        db.settings.clear(),
        db.bodyEntries.clear(),
      ])
      await db.exercises.bulkPut(d.exercises as never[])
      await db.plans.bulkPut(d.plans as never[])
      await db.planDays.bulkPut(d.planDays as never[])
      await db.planExercises.bulkPut(d.planExercises as never[])
      await db.workouts.bulkPut(d.workouts as never[])
      await db.workoutExercises.bulkPut(d.workoutExercises as never[])
      await db.workoutSets.bulkPut(d.workoutSets as never[])
      await db.personalRecords.bulkPut(d.personalRecords as never[])
      await db.settings.bulkPut(d.settings.filter((s) => s.key !== 'seedVersion') as never[])
      await db.bodyEntries.bulkPut(d.bodyEntries as never[])
      if (d.cardioSessions) {
        await db.cardioSessions.clear()
        await db.cardioSessions.bulkPut(d.cardioSessions as never[])
      }
      if (d.machines) {
        await db.machines.clear()
        await db.machines.bulkPut(d.machines as never[])
      }
    },
  )
  // Eingebaute Übungen wieder einspielen (seedVersion wurde nicht übernommen)
  await ensureSeed(db)
  await setSetting('lastBackupAt', file.exportedAt, db)
}

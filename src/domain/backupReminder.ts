import type { Settings } from '@/db/types'

const DAY_MS = 86_400_000
/** Nach so vielen Tagen ohne Sicherung erscheint die Erinnerung */
export const BACKUP_REMINDER_DAYS = 14
/** „Später“ verschiebt die Erinnerung um so viele Tage */
export const BACKUP_SNOOZE_DAYS = 3

/** Letzte gültige Sicherung: von Hand geteilt oder (Android) automatisch abgelegt, solange die automatische klappt */
export function lastSavedAt(s: Pick<Settings, 'lastBackupAt' | 'lastAutoBackupAt' | 'autoBackupError'>): number {
  return Math.max(s.lastBackupAt ?? 0, s.autoBackupError ? 0 : (s.lastAutoBackupAt ?? 0))
}

/**
 * Soll an ein Backup erinnert werden?
 * Gezählt wird ab der letzten Sicherung – wurde noch nie gesichert, ab dem ersten Training
 * (wer gerade erst anfängt, wird nicht sofort gedrängt). Ohne Trainings gibt es nichts zu sichern.
 */
export function backupReminderDue(
  s: Pick<Settings, 'lastBackupAt' | 'lastAutoBackupAt' | 'autoBackupError' | 'backupReminderSnoozedUntil'>,
  firstWorkoutAt: number | undefined,
  now: number,
): boolean {
  if (firstWorkoutAt == null) return false
  if ((s.backupReminderSnoozedUntil ?? 0) > now) return false
  const since = Math.max(lastSavedAt(s), firstWorkoutAt)
  return now - since >= BACKUP_REMINDER_DAYS * DAY_MS
}

/** Ganze Tage seit der letzten Sicherung (undefined = noch nie gesichert) */
export function daysSinceBackup(s: Pick<Settings, 'lastBackupAt' | 'lastAutoBackupAt' | 'autoBackupError'>, now: number): number | undefined {
  const last = lastSavedAt(s)
  return last > 0 ? Math.floor((now - last) / DAY_MS) : undefined
}

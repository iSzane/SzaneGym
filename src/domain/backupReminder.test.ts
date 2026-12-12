import { describe, expect, it } from 'vitest'
import { backupReminderDue, daysSinceBackup } from './backupReminder'

const DAY = 86_400_000
const NOW = 1_800_000_000_000

describe('Backup-Erinnerung', () => {
  it('ohne Trainings: keine Erinnerung', () => {
    expect(backupReminderDue({}, undefined, NOW)).toBe(false)
  })
  it('nie gesichert: zählt ab dem ersten Training (nicht sofort)', () => {
    expect(backupReminderDue({}, NOW - 3 * DAY, NOW)).toBe(false)
    expect(backupReminderDue({}, NOW - 14 * DAY, NOW)).toBe(true)
  })
  it('letzte Sicherung unter 14 Tagen: keine Erinnerung, ab 14 Tagen schon', () => {
    expect(backupReminderDue({ lastBackupAt: NOW - 13 * DAY }, NOW - 90 * DAY, NOW)).toBe(false)
    expect(backupReminderDue({ lastBackupAt: NOW - 14 * DAY }, NOW - 90 * DAY, NOW)).toBe(true)
  })
  it('Android: automatische Sicherung zählt – außer sie ist fehlgeschlagen', () => {
    expect(backupReminderDue({ lastAutoBackupAt: NOW - 2 * DAY }, NOW - 90 * DAY, NOW)).toBe(false)
    expect(backupReminderDue({ lastAutoBackupAt: NOW - 2 * DAY, autoBackupError: 'kein Zugriff' }, NOW - 90 * DAY, NOW)).toBe(true)
  })
  it('„Später“ verschiebt die Erinnerung bis zum gesetzten Zeitpunkt', () => {
    expect(backupReminderDue({ backupReminderSnoozedUntil: NOW + DAY }, NOW - 90 * DAY, NOW)).toBe(false)
    expect(backupReminderDue({ backupReminderSnoozedUntil: NOW - 1 }, NOW - 90 * DAY, NOW)).toBe(true)
  })
  it('Tage seit der letzten Sicherung', () => {
    expect(daysSinceBackup({}, NOW)).toBeUndefined()
    expect(daysSinceBackup({ lastBackupAt: NOW - 20.5 * DAY }, NOW)).toBe(20)
  })
})

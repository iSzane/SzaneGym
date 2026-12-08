import { describe, expect, it } from 'vitest'
import { exportBackup, parseBackup, restoreBackup } from '@/domain/backup'
import { lastWeekStarts, targetProgress, weekStartOf, weekTotals } from '@/domain/cardio'
import { freshDb } from '@/test/testDb'
import { addCardioSession, deleteCardioSession, updateCardioSession } from './cardio'
import { DEFAULT_SETTINGS } from './settings'

const MON = new Date(2026, 11, 7, 12).getTime() // Montag
const MIN = 60_000

describe('Ausdauertraining', () => {
  it('ist standardmäßig ausgeschaltet', () => {
    expect(DEFAULT_SETTINGS.showCardio).toBe(false)
  })

  it('harte Minuten zählen doppelt, Wochen beginnen am Montag', () => {
    const sessions = [
      { date: MON, minutes: 30, intensity: 'easy' as const },
      { date: MON + 60 * MIN, minutes: 20, intensity: 'hard' as const },
      { date: MON - 3 * 24 * 60 * MIN, minutes: 60, intensity: 'moderate' as const }, // Vorwoche
    ]
    const w = weekTotals(sessions, weekStartOf(MON))
    expect(w).toMatchObject({ easy: 30, hard: 20, total: 50, equivalent: 70, count: 2 })
    expect(targetProgress(w)).toBeCloseTo(70 / 150)
    expect(targetProgress({ ...w, equivalent: 400 })).toBe(1)
    expect(lastWeekStarts(MON, 3)).toHaveLength(3)
  })

  it('erfasst, ändert und löscht Einheiten und bereinigt Eingaben', async () => {
    const db = await freshDb()
    const s = await addCardioSession({ date: MON, type: 'run', minutes: 45, intensity: 'easy', avgHr: 999, rpe: 11 }, db)
    expect(s.minutes).toBe(45)
    expect(s.avgHr).toBeUndefined()
    expect(s.rpe).toBeUndefined()
    await updateCardioSession(s.id, { date: MON, type: 'bike', minutes: 50, intensity: 'hard', avgHr: 150 }, db)
    expect((await db.cardioSessions.get(s.id))).toMatchObject({ type: 'bike', minutes: 50, avgHr: 150 })
    await deleteCardioSession(s.id, db)
    expect(await db.cardioSessions.count()).toBe(0)
  })

  it('wird im Backup gesichert und wiederhergestellt', async () => {
    const db = await freshDb()
    await addCardioSession({ date: MON, type: 'walk', minutes: 30, intensity: 'easy' }, db)
    const file = parseBackup(JSON.stringify(await exportBackup(db)))
    const other = await freshDb()
    await restoreBackup(file, other)
    expect(await other.cardioSessions.count()).toBe(1)
  })
})

import type { CardioIntensity, CardioType } from '@/domain/cardio'
import { newId } from '@/lib/id'
import { db as defaultDb, type SzaneGymDB } from './db'
import type { CardioSession } from './types'

export interface CardioInput {
  date: number
  type: CardioType
  minutes: number
  intensity: CardioIntensity
  avgHr?: number
  rpe?: number
  distanceKm?: number
  notes?: string
}

const clean = (i: CardioInput): CardioInput => ({
  date: i.date,
  type: i.type,
  minutes: Math.min(1440, Math.max(1, Math.round(i.minutes))),
  intensity: i.intensity,
  avgHr: i.avgHr && i.avgHr >= 30 && i.avgHr <= 250 ? Math.round(i.avgHr) : undefined,
  rpe: i.rpe && i.rpe >= 1 && i.rpe <= 10 ? Math.round(i.rpe) : undefined,
  distanceKm: i.distanceKm && i.distanceKm > 0 && i.distanceKm < 1000 ? Math.round(i.distanceKm * 100) / 100 : undefined,
  notes: i.notes?.trim() || undefined,
})

export async function addCardioSession(input: CardioInput, db: SzaneGymDB = defaultDb): Promise<CardioSession> {
  const s: CardioSession = { id: newId(), createdAt: Date.now(), ...clean(input) }
  await db.cardioSessions.add(s)
  return s
}

export async function updateCardioSession(id: string, input: CardioInput, db: SzaneGymDB = defaultDb): Promise<void> {
  const existing = await db.cardioSessions.get(id)
  if (!existing) return
  await db.cardioSessions.put({ id, createdAt: existing.createdAt, ...clean(input) })
}

export async function deleteCardioSession(id: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.cardioSessions.delete(id)
}

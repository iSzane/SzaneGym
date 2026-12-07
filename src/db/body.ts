// Körperdaten & Gewichtstracking – ein Eintrag pro Tag.
import type { SzaneGymDB } from './db'
import { db as defaultDb } from './db'
import type { BodyEntry } from './types'
import { newId } from '@/lib/id'

export function dayStart(at: number | Date = Date.now()): number {
  const d = new Date(at)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** Alle Einträge, neueste zuerst */
export async function bodyEntries(db: SzaneGymDB = defaultDb): Promise<BodyEntry[]> {
  return (await db.bodyEntries.orderBy('date').toArray()).reverse()
}

export type BodyValues = Pick<BodyEntry, 'weight' | 'bodyFat' | 'waist' | 'muscleMass'>

/**
 * Speichert die Werte für einen Tag. Gibt es dort schon einen Eintrag, wird er überschrieben
 * (leere Werte entfernen das Feld). Ohne jeden Wert wird der Eintrag gelöscht.
 */
export async function saveBodyEntry(date: number, values: BodyValues, db: SzaneGymDB = defaultDb): Promise<void> {
  const day = dayStart(date)
  const clean: BodyValues = {
    weight: values.weight && values.weight > 0 ? values.weight : undefined,
    bodyFat: values.bodyFat && values.bodyFat > 0 ? values.bodyFat : undefined,
    waist: values.waist && values.waist > 0 ? values.waist : undefined,
    muscleMass: values.muscleMass && values.muscleMass > 0 ? values.muscleMass : undefined,
  }
  const existing = await db.bodyEntries.where('date').equals(day).first()
  if (clean.weight == null && clean.bodyFat == null && clean.waist == null && clean.muscleMass == null) {
    if (existing) await db.bodyEntries.delete(existing.id)
    return
  }
  if (existing) await db.bodyEntries.put({ ...existing, ...clean })
  else await db.bodyEntries.add({ id: newId(), date: day, createdAt: Date.now(), ...clean })
}

export async function deleteBodyEntry(id: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.bodyEntries.delete(id)
}

/** Body-Mass-Index (kg / m²), auf eine Nachkommastelle */
export function bmi(weightKg: number, heightCm: number): number {
  const m = heightCm / 100
  return Math.round((weightKg / (m * m)) * 10) / 10
}

/** Gewichtsveränderung ggü. dem jüngsten Eintrag, der mindestens `days` Tage älter ist (null = kein Vergleich) */
export function weightChange(entries: BodyEntry[], days: number): number | null {
  const withWeight = entries.filter((e) => e.weight != null)
  const latest = withWeight[0]
  if (!latest) return null
  // Kalendertage statt fester Millisekunden – sonst verschiebt die Zeitumstellung die Grenze um eine Stunde
  const limit = new Date(latest.date)
  limit.setDate(limit.getDate() - days)
  const ref = withWeight.find((e) => e.date <= limit.getTime())
  return ref ? Math.round((latest.weight! - ref.weight!) * 10) / 10 : null
}

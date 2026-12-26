import { z } from 'zod'
import { normalizeWeights } from '@/domain/machines'
import type { MachinesFile } from '@/domain/machineShare'
import { newId } from '@/lib/id'
import { db as defaultDb, type SzaneGymDB } from './db'
import bundled from './seed/machines.json'
import type { Machine } from './types'

/** Eintrag im Online-Katalog (ohne Gewichtsstufen – die sind je Gym verschieden) */
export const catalogEntrySchema = z.object({
  key: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  brand: z.string().max(80).default(''),
  series: z.string().max(80).optional(),
  kind: z.enum(['selectorized', 'plate_loaded', 'other']).default('other'),
  exerciseKeys: z.array(z.string()).default([]),
  /** Geprüfte Stufen (am Gerät abgelesen) */
  certified: z.boolean().optional(),
  weights: z.array(z.number()).max(200).optional(),
  addOns: z.array(z.number()).max(4).optional(),
  baseWeight: z.number().min(0).max(500).optional(),
})
export type CatalogEntry = z.infer<typeof catalogEntrySchema>

const catalogSchema = z.object({ version: z.number(), machines: z.array(catalogEntrySchema).max(2000) })
export type MachineCatalog = z.infer<typeof catalogSchema>

/**
 * Online-Katalog = die zuletzt ausgerollte Fassung (GitHub Pages, per Versions-Tag veröffentlicht).
 * Bewusst nicht der main-Branch: Änderungen erreichen das iPhone erst nach dem Ausrollen.
 */
export const CATALOG_URL = 'https://iszane.github.io/SzaneGym/machines.json'
const CACHE_KEY = 'szanegym.machineCatalog'

export function parseCatalog(json: unknown): MachineCatalog | null {
  const r = catalogSchema.safeParse(json)
  return r.success ? r.data : null
}

export const BUNDLED_CATALOG: MachineCatalog = parseCatalog(bundled) ?? { version: 0, machines: [] }

/** Neuere Online-Fassung (zuletzt geladen) oder die eingebaute */
export function loadCatalog(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): MachineCatalog {
  try {
    const cached = parseCatalog(JSON.parse(storage?.getItem(CACHE_KEY) ?? 'null'))
    if (cached && cached.version >= BUNDLED_CATALOG.version) return cached
  } catch {
    // kaputter Cache → eingebaute Fassung
  }
  return BUNDLED_CATALOG
}

/** Lädt den Katalog online. Gibt die neue Fassung zurück oder wirft einen Fehler (z. B. offline). */
export async function refreshCatalog(fetchFn: typeof fetch = fetch, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage): Promise<MachineCatalog> {
  // Schlechtes Netz im Gym: nach 10 s aufgeben statt ewig zu warten (gilt auch fürs Herunterladen selbst)
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 10_000)
  let catalog: MachineCatalog | null
  try {
    const res = await fetchFn(CATALOG_URL, { cache: 'no-store', signal: abort.signal })
    if (!res.ok) throw new Error(`Katalog nicht erreichbar (${res.status})`)
    catalog = parseCatalog(await res.json())
  } finally {
    clearTimeout(timer)
  }
  if (!catalog) throw new Error('Der Katalog hat ein unbekanntes Format.')
  storage?.setItem(CACHE_KEY, JSON.stringify(catalog))
  return catalog
}

/** Katalog-Gerät zu „Meine Geräte“ hinzufügen. Gewichtsstufen bleiben leer, bis sie erfasst werden. */
export async function addCatalogMachine(entry: CatalogEntry, db: SzaneGymDB = defaultDb): Promise<Machine> {
  const existing = await db.machines.where('catalogKey').equals(entry.key).first()
  if (existing) return existing
  const machine: Machine = {
    id: newId(),
    catalogKey: entry.key,
    name: entry.name,
    brand: entry.brand,
    series: entry.series,
    kind: entry.kind,
    exerciseKeys: entry.exerciseKeys,
    weights: entry.certified ? normalizeWeights(entry.weights ?? []) : [],
    ...(entry.certified && entry.addOns?.length ? { addOns: entry.addOns } : {}),
    ...(entry.baseWeight ? { baseWeight: entry.baseWeight } : {}),
    ...(entry.certified ? { certified: true } : {}),
    updatedAt: Date.now(),
  }
  await db.machines.add(machine)
  return machine
}

export async function addCustomMachine(name: string, kind: Machine['kind'] = 'other', db: SzaneGymDB = defaultDb): Promise<Machine> {
  const machine: Machine = { id: newId(), name: name.trim() || 'Gerät', brand: '', kind, exerciseKeys: [], weights: [], updatedAt: Date.now() }
  await db.machines.add(machine)
  return machine
}

export async function updateMachine(id: string, changes: Partial<Pick<Machine, 'name' | 'brand' | 'kind' | 'weights' | 'addOns' | 'baseWeight' | 'notes' | 'seatHeight' | 'exerciseKeys'>>, db: SzaneGymDB = defaultDb): Promise<void> {
  const next = { ...changes, updatedAt: Date.now() }
  if (changes.weights) next.weights = normalizeWeights(changes.weights)
  // Geänderte Stufen sind nicht mehr „geprüft“
  if (changes.weights || changes.addOns) await db.machines.update(id, { ...next, certified: undefined })
  else await db.machines.update(id, next)
}

/** Löscht das Gerät; Planübungen verlieren nur die Verknüpfung (Gewichte im Verlauf bleiben unberührt). */
export async function deleteMachine(id: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', [db.machines, db.planExercises], async () => {
    await db.machines.delete(id)
    await db.planExercises.filter((pe) => pe.machineId === id).modify((pe) => {
      delete pe.machineId
    })
  })
}

/** Planübung diesem Gerät zuweisen (ersetzt ein anderes Gerät dieser Übung) bzw. mit undefined lösen */
export async function assignMachine(planExerciseId: string, machineId: string | undefined, db: SzaneGymDB = defaultDb): Promise<void> {
  const pe = await db.planExercises.get(planExerciseId)
  if (!pe) return
  await db.planExercises.update(planExerciseId, { machineId })
  const day = await db.planDays.get(pe.planDayId)
  if (day) await db.plans.update(day.planId, { updatedAt: Date.now() })
}

export interface MachineImportResult {
  added: number
  filled: number
  kept: number
}

/**
 * Geräte aus einer Datei übernehmen – ohne etwas zu überschreiben:
 * unbekannte Geräte werden angelegt, bekannte (gleicher Katalog-Schlüssel oder Name) bekommen nur Stufen, wenn sie noch keine haben.
 */
export async function importMachines(file: MachinesFile, db: SzaneGymDB = defaultDb): Promise<MachineImportResult> {
  const result: MachineImportResult = { added: 0, filled: 0, kept: 0 }
  await db.transaction('rw', db.machines, async () => {
    const existing = await db.machines.toArray()
    for (const m of file.machines) {
      const match = existing.find((e) => (m.catalogKey && e.catalogKey === m.catalogKey) || e.name.trim().toLowerCase() === m.name.trim().toLowerCase())
      if (!match) {
        const created: Machine = { id: newId(), catalogKey: m.catalogKey, name: m.name, brand: m.brand, series: m.series, kind: m.kind, exerciseKeys: m.exerciseKeys, weights: m.weights, addOns: m.addOns, baseWeight: m.baseWeight, updatedAt: Date.now() }
        await db.machines.add(created)
        existing.push(created)
        result.added++
      } else if (match.weights.length === 0 && m.weights.length > 0) {
        await db.machines.update(match.id, { weights: m.weights, ...(m.addOns ? { addOns: m.addOns } : {}), updatedAt: Date.now() })
        match.weights = m.weights
        result.filled++
      } else {
        result.kept++
      }
    }
  })
  return result
}

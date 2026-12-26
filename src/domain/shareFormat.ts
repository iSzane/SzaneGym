/**
 * Plan teilen & importieren – KONZEPT.md Kap. 5.
 * Reine Logik (Format, Validierung, Kodierung, Import-Regeln) – unabhängig von Android/Web.
 */
import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate'
import { z } from 'zod'
import type { SzaneGymDB } from '@/db/db'
import { db as defaultDb } from '@/db/db'
import { getDayExercises, getDays, uniquePlanName } from '@/db/plans'
import { getSettings, setSetting } from '@/db/settings'
import { EQUIPMENT, MUSCLES, type Exercise, type Plan, type PlanDay, type PlanExercise } from '@/db/types'
import { newId } from '@/lib/id'
import { formatRest } from '@/lib/format'
import { DEFAULT_WEIGHT_STEP } from '@/lib/labels'

export const PLAN_FORMAT = 'szanegym.plan'
export const PLAN_FORMAT_VERSION = 1
export const CODE_PREFIX = 'SZANEGYM:'
export const FILE_EXTENSION = '.szanegym'

// ---------- Schema ----------

const muscle = z.enum(MUSCLES)

const sharedExercise = z.object({
  key: z.string().min(1).max(80),
  name: z.string().min(1).max(120),
  primaryMuscle: muscle,
  secondaryMuscles: z.array(muscle).max(10).default([]),
  equipment: z.enum(EQUIPMENT),
  category: z.enum(['compound', 'isolation']),
  type: z.enum(['weight_reps', 'reps', 'time']).default('weight_reps'),
  cue: z.string().max(500).default(''),
})

const sharedPlanExercise = z.object({
  exerciseKey: z.string().min(1).max(80),
  sets: z.number().int().min(1).max(20),
  repMin: z.number().int().min(1).max(600),
  repMax: z.number().int().min(1).max(600),
  targetRir: z.number().int().min(0).max(10).default(1),
  restSeconds: z.number().int().min(0).max(1800),
  weightStep: z.number().min(0).max(100),
  // Negativ = Unterstützung bei Körpergewichtsübungen (z. B. unterstützte Klimmzüge)
  weight: z.number().min(-300).max(2000).nullable().default(null),
  warmupSets: z.number().int().min(0).max(10).default(0),
  setPlans: z
    .array(z.object({ repMin: z.number().int().min(1).max(600), repMax: z.number().int().min(1).max(600), weight: z.number().min(-300).max(2000).optional() }))
    .max(20)
    .optional(),
  supersetGroup: z.number().int().nullable().default(null),
  notes: z.string().max(500).default(''),
})

export const planFileSchema = z
  .object({
    format: z.literal(PLAN_FORMAT),
    version: z.number().int().min(1),
    exportedAt: z.string(),
    author: z.string().max(60).default(''),
    plan: z.object({
      id: z.string().min(1).max(80),
      name: z.string().min(1).max(120),
      days: z
        .array(
          z.object({
            name: z.string().min(1).max(120),
            shortLabel: z.string().max(3).optional(),
            labelColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
            // Symbol-Schlüssel; unbekannte (neuere App) werden einfach nicht angezeigt
            icon: z.string().regex(/^[a-z_]{1,30}$/).optional(),
            exercises: z.array(sharedPlanExercise).max(50),
          }),
        )
        .max(14),
    }),
    /** Alle im Plan benutzten Übungen – so kann der Empfänger fehlende (eigene/neuere) Übungen anlegen. */
    exercises: z.array(sharedExercise).max(500),
  })
  .superRefine((file, ctx) => {
    if (file.version > PLAN_FORMAT_VERSION) {
      ctx.addIssue({ code: 'custom', message: 'Dieser Plan stammt aus einer neueren App-Version. Bitte App aktualisieren.' })
    }
    const keys = new Set(file.exercises.map((e) => e.key))
    for (const day of file.plan.days) {
      for (const ex of day.exercises) {
        if (!keys.has(ex.exerciseKey)) {
          ctx.addIssue({ code: 'custom', message: `Unbekannte Übung im Plan: ${ex.exerciseKey}` })
        }
      }
    }
  })

export type PlanFile = z.infer<typeof planFileSchema>

// ---------- Export ----------

export interface ExportOptions {
  includeWeights: boolean
}

export async function exportPlan(planId: string, opts: ExportOptions, db: SzaneGymDB = defaultDb): Promise<PlanFile> {
  const plan = await db.plans.get(planId)
  if (!plan) throw new Error('Plan nicht gefunden')
  const { userName } = await getSettings(db)
  const days = await getDays(planId, db)
  const usedExercises = new Map<string, Exercise>()

  const fileDays: PlanFile['plan']['days'] = []
  for (const day of days) {
    const exercises: PlanFile['plan']['days'][number]['exercises'] = []
    for (const pe of await getDayExercises(day.id, db)) {
      const ex = await db.exercises.get(pe.exerciseId)
      if (!ex) continue
      usedExercises.set(ex.key, ex)
      exercises.push({
        exerciseKey: ex.key,
        sets: pe.sets,
        repMin: pe.repMin,
        repMax: pe.repMax,
        targetRir: pe.targetRir,
        restSeconds: pe.restSeconds,
        weightStep: pe.weightStep,
        weight: opts.includeWeights && pe.startWeight != null ? pe.startWeight : null,
        supersetGroup: pe.supersetGroup ?? null,
        notes: pe.notes,
        warmupSets: pe.warmupSets ?? 0,
        ...(pe.setPlans?.length ? { setPlans: pe.setPlans.map((s) => ({ repMin: s.repMin, repMax: s.repMax, ...(opts.includeWeights && s.weight != null ? { weight: s.weight } : {}) })) } : {}),
      })
    }
    fileDays.push({ name: day.name, ...(day.shortLabel ? { shortLabel: day.shortLabel } : {}), ...(day.labelColor ? { labelColor: day.labelColor } : {}), ...(day.icon ? { icon: day.icon } : {}), exercises })
  }

  return {
    format: PLAN_FORMAT,
    version: PLAN_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    author: userName,
    plan: { id: plan.id, name: plan.name, days: fileDays },
    exercises: [...usedExercises.values()].map((e) => ({
      key: e.key,
      name: e.name,
      primaryMuscle: e.primaryMuscle,
      secondaryMuscles: e.secondaryMuscles,
      equipment: e.equipment,
      category: e.category,
      type: e.type,
      cue: e.cue,
    })),
  }
}

export function planFileToJson(file: PlanFile): string {
  return JSON.stringify(file, null, 2)
}

export function planFileName(file: PlanFile): string {
  const base = file.plan.name
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
  return `${base || 'Plan'}${FILE_EXTENSION}`
}

// ---------- Code (komprimierter Text für WhatsApp) ----------

export function encodePlanCode(file: PlanFile): string {
  const gz = gzipSync(strToU8(JSON.stringify(file)), { level: 9 })
  return CODE_PREFIX + bytesToBase64Url(gz)
}

/** Weit mehr, als ein Plan je braucht – schützt vor absichtlich aufgeblähten Codes */
const MAX_PLAN_BYTES = 2_000_000

function gunzipPlan(bytes: Uint8Array): Uint8Array {
  // Die letzten 4 Bytes nennen die entpackte Größe; mehr als das legt gunzipSync nicht an
  const size = bytes.length < 4 ? 0 : new DataView(bytes.buffer, bytes.byteOffset + bytes.length - 4, 4).getUint32(0, true)
  if (size > MAX_PLAN_BYTES) throw new Error('zu groß')
  return gunzipSync(bytes)
}

/** Liest einen Code – auch wenn er in einer längeren WhatsApp-Nachricht steckt oder Umbrüche enthält. */
export function decodePlanCode(text: string): unknown {
  const idx = text.indexOf(CODE_PREFIX)
  if (idx < 0) throw new ImportError('Kein SzaneGym-Code gefunden.')
  // Der Code kann durch Umbrüche zerteilt sein, und danach kann noch Text stehen („Viel Spaß“):
  // Stücke aus Code-Zeichen nacheinander anhängen, bis sich ein gültiger Plan ergibt (längste passende Fassung).
  const rest = text.slice(idx + CODE_PREFIX.length, idx + CODE_PREFIX.length + MAX_PLAN_BYTES)
  const pieces: string[] = []
  for (const token of rest.split(/\s+/)) {
    const m = token.match(/^[A-Za-z0-9_-]+/)?.[0]
    if (!m) break
    pieces.push(m)
    if (m.length < token.length || pieces.length >= 1000) break
  }
  if (pieces.length === 0) throw new ImportError('Der Code ist leer oder unvollständig.')
  for (let n = pieces.length; n >= 1; n--) {
    try {
      return JSON.parse(strFromU8(gunzipPlan(base64UrlToBytes(pieces.slice(0, n).join('')))))
    } catch {
      /* kürzer versuchen */
    }
  }
  throw new ImportError('Der Code ist beschädigt oder unvollständig. Bitte die ganze Nachricht kopieren.')
}

// ---------- Lesbarer Text ----------

export function planToReadableText(file: PlanFile): string {
  const names = new Map(file.exercises.map((e) => [e.key, e.name]))
  const lines: string[] = [`🏋️ ${file.plan.name}`]
  if (file.author) lines.push(`von ${file.author}`)
  for (const day of file.plan.days) {
    lines.push('', `*${day.name}*`)
    day.exercises.forEach((e, i) => {
      const weight = e.weight != null ? ` · ${formatKg(e.weight)} kg` : ''
      lines.push(`${i + 1}. ${names.get(e.exerciseKey) ?? e.exerciseKey} – ${e.sets} × ${e.repMin}–${e.repMax}${weight} · ${formatRest(e.restSeconds)} Pause`)
    })
  }
  lines.push('', 'Ziel: 0–2 Wdh. vor Muskelversagen', '— erstellt mit SzaneGym')
  return lines.join('\n')
}

// ---------- Import ----------

export class ImportError extends Error {}

/** Erkennt automatisch: JSON-Datei oder Code. */
export function parseImport(input: string): PlanFile {
  const text = input.trim().replace(/^﻿/, '')
  let raw: unknown
  if (text.startsWith('{')) {
    try {
      raw = JSON.parse(text)
    } catch {
      throw new ImportError('Die Datei ist beschädigt (kein gültiges Format).')
    }
  } else {
    raw = decodePlanCode(text)
  }
  if (typeof raw === 'object' && raw && 'format' in raw && raw.format !== PLAN_FORMAT) {
    throw new ImportError('Das ist kein SzaneGym-Plan.')
  }
  const result = planFileSchema.safeParse(raw)
  if (!result.success) {
    const custom = result.error.issues.find((i) => i.code === 'custom')
    throw new ImportError(custom?.message ?? 'Die Datei ist kein gültiger SzaneGym-Plan.')
  }
  return result.data
}

export interface ImportPreview {
  file: PlanFile
  dayCount: number
  exerciseCount: number
  /** Ein Plan mit derselben ID existiert schon (früher importiert oder selbst erstellt) */
  existing?: Plan
  /** Übungen, die beim Empfänger neu angelegt werden */
  newExercises: string[]
}

export async function previewImport(file: PlanFile, db: SzaneGymDB = defaultDb): Promise<ImportPreview> {
  const existingKeys = new Set(
    (await db.exercises.where('key').anyOf(file.exercises.map((e) => e.key)).toArray()).map((e) => e.key),
  )
  return {
    file,
    dayCount: file.plan.days.length,
    exerciseCount: file.plan.days.reduce((n, d) => n + d.exercises.length, 0),
    existing: await db.plans.get(file.plan.id),
    newExercises: file.exercises.filter((e) => !existingKeys.has(e.key)).map((e) => e.name),
  }
}

export type ImportMode = 'update' | 'copy'

/**
 * Importiert einen Plan als unabhängige Kopie (Kap. 5.2).
 * - Neuer Plan: übernimmt die Plan-ID → späteres „Aktualisieren“ möglich.
 * - mode 'update': ersetzt Tage/Übungen des vorhandenen Plans mit derselben ID.
 * - mode 'copy': legt einen weiteren Plan mit neuer ID an.
 */
export async function importPlan(file: PlanFile, mode: ImportMode = 'copy', db: SzaneGymDB = defaultDb): Promise<Plan> {
  return db.transaction('rw', [db.plans, db.planDays, db.planExercises, db.exercises, db.settings], async () => {
    // 1. Übungen zuordnen bzw. fehlende anlegen
    const idByKey = new Map<string, string>()
    for (const se of file.exercises) {
      const found = await db.exercises.where('key').equals(se.key).first()
      if (found) {
        idByKey.set(se.key, found.id)
        continue
      }
      const ex: Exercise = {
        id: newId(),
        key: se.key,
        name: se.name,
        primaryMuscle: se.primaryMuscle,
        secondaryMuscles: se.secondaryMuscles.filter((m) => m !== se.primaryMuscle),
        equipment: se.equipment,
        category: se.category,
        type: se.type,
        isRecommended: false,
        isCustom: true,
        cue: se.cue,
        defaultWeightStep: DEFAULT_WEIGHT_STEP[se.equipment],
      }
      await db.exercises.add(ex)
      idByKey.set(se.key, ex.id)
    }

    // 2. Plan anlegen oder aktualisieren
    const now = Date.now()
    const existing = await db.plans.get(file.plan.id)
    const author = file.author.trim()
    let plan: Plan
    // Beim Aktualisieren: bisherige Tage (nach Reihenfolge) und Planübungen werden weiterverwendet,
    // damit Tagesrotation, „zuletzt gemacht“, Verlauf-Verknüpfungen und Gerätezuordnungen erhalten bleiben
    let oldDays: PlanDay[] = []
    const oldPes = new Map<string, PlanExercise[]>()

    if (existing && mode === 'update') {
      oldDays = (await db.planDays.where('planId').equals(existing.id).toArray()).sort((a, b) => a.orderIndex - b.orderIndex)
      const dayIds = oldDays.map((d) => d.id)
      for (const pe of await db.planExercises.where('planDayId').anyOf(dayIds).toArray()) {
        oldPes.set(pe.planDayId, [...(oldPes.get(pe.planDayId) ?? []), pe])
      }
      await db.planExercises.where('planDayId').anyOf(dayIds).delete()
      await db.planDays.bulkDelete(dayIds.slice(file.plan.days.length))
      plan = {
        ...existing,
        name: await uniquePlanName(file.plan.name, db, existing.id),
        author: author || existing.author,
        importedFrom: author || existing.importedFrom,
        importedAt: now,
        updatedAt: now,
      }
      await db.plans.put(plan)
    } else {
      const desired = author ? `${file.plan.name} (von ${author})` : file.plan.name
      const nameTaken = await db.plans.filter((p) => p.name.toLowerCase() === file.plan.name.toLowerCase()).count()
      plan = {
        id: existing ? newId() : file.plan.id,
        name: await uniquePlanName(nameTaken ? desired : file.plan.name, db),
        author: author || undefined,
        importedFrom: author || undefined,
        importedAt: now,
        createdAt: now,
        updatedAt: now,
      }
      await db.plans.add(plan)
      const { activePlanId } = await getSettings(db)
      if (!activePlanId || !(await db.plans.get(activePlanId))) await setSetting('activePlanId', plan.id, db)
    }

    // 3. Tage + Übungen
    for (const [dayIndex, day] of file.plan.days.entries()) {
      const dayId = oldDays[dayIndex]?.id ?? newId()
      await db.planDays.put({ id: dayId, planId: plan.id, name: day.name, shortLabel: day.shortLabel || undefined, labelColor: day.labelColor, icon: day.icon, orderIndex: dayIndex })
      // Gleiche Übung am gleichen Tag → gleiche Planübung (ID + Gerät) wie bisher
      const unused = [...(oldPes.get(dayId) ?? [])].sort((a, b) => a.orderIndex - b.orderIndex)
      const takeOld = (exerciseId: string) => {
        const i = unused.findIndex((pe) => pe.exerciseId === exerciseId)
        return i >= 0 ? unused.splice(i, 1)[0] : undefined
      }
      const rows: PlanExercise[] = day.exercises.map((e, i) => {
        const old = takeOld(idByKey.get(e.exerciseKey)!)
        return {
        id: old?.id ?? newId(),
        ...(old?.machineId ? { machineId: old.machineId } : {}),
        planDayId: dayId,
        exerciseId: idByKey.get(e.exerciseKey)!,
        orderIndex: i,
        supersetGroup: e.supersetGroup ?? undefined,
        sets: e.sets,
        repMin: Math.min(e.repMin, e.repMax),
        repMax: Math.max(e.repMin, e.repMax),
        targetRir: e.targetRir,
        restSeconds: e.restSeconds,
        startWeight: e.weight ?? undefined,
        weightStep: e.weightStep,
        notes: e.notes,
        ...(e.warmupSets ? { warmupSets: e.warmupSets } : {}),
        ...(e.setPlans?.length ? { setPlans: e.setPlans.slice(0, e.sets) } : {}),
        }
      })
      await db.planExercises.bulkAdd(rows)
    }
    return plan
  })
}

// ---------- Hilfen ----------

function formatKg(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ',')
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlToBytes(s: string): Uint8Array {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)
  const bin = atob(b64)
  const out = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

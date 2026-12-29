import type { SzaneGymDB } from './db'
import { db as defaultDb } from './db'
import type { Exercise, Plan, PlanDay, PlanExercise } from './types'
import { getSettings, setSetting } from './settings'
import { newId } from '@/lib/id'
import { adoptSeatHeight } from './seatHeight'
import { rangesOverlap } from '@/domain/progression'

/**
 * Planübung, deren Vorgaben für eine Übung gelten: zuerst aus dem aktiven Plan, sonst aus dem zuletzt
 * geänderten Plan; archivierte und verwaiste Pläne zählen nicht.
 */
export async function knownPlanExercise(exerciseId: string, db: SzaneGymDB = defaultDb): Promise<PlanExercise | undefined> {
  const pes = await db.planExercises.where('exerciseId').equals(exerciseId).toArray()
  if (pes.length === 0) return undefined
  const days = new Map((await db.planDays.bulkGet([...new Set(pes.map((pe) => pe.planDayId))])).filter((d) => !!d).map((d) => [d!.id, d!]))
  const plans = new Map((await db.plans.bulkGet([...new Set([...days.values()].map((d) => d.planId))])).filter((p) => !!p && !p.archivedAt).map((p) => [p!.id, p!]))
  const { activePlanId } = await getSettings(db)
  const rank = (pe: PlanExercise) => {
    const plan = plans.get(days.get(pe.planDayId)?.planId ?? '')
    if (!plan) return -Infinity
    return plan.id === activePlanId ? Infinity : plan.updatedAt
  }
  const best = pes.reduce((a, b) => (rank(b) > rank(a) ? b : a))
  return rank(best) === -Infinity ? undefined : best
}

/** Standardwerte für eine neu hinzugefügte Übung. Steht sie schon in einem Plan, kommen Gewicht, Schritt und Gerät von dort. */
export async function defaultPlanExercise(
  exercise: Exercise,
  db: SzaneGymDB = defaultDb,
): Promise<Omit<PlanExercise, 'id' | 'planDayId' | 'orderIndex'>> {
  const s = await getSettings(db)
  const time = exercise.type === 'time'
  const known = await knownPlanExercise(exercise.id, db)
  const range = time ? { repMin: 30, repMax: 60 } : { repMin: 6, repMax: 12 }
  return {
    exerciseId: exercise.id,
    sets: 3,
    // Halteübungen in Sekunden
    ...range,
    targetRir: 1,
    restSeconds: exercise.category === 'compound' ? s.restCompoundSeconds : s.restIsolationSeconds,
    weightStep: known?.weightStep ?? exercise.defaultWeightStep,
    ...(known?.machineId ? { machineId: known.machineId } : {}),
    ...(known?.startWeight != null && rangesOverlap(known, range) ? { startWeight: known.startWeight, startWeightSetAt: known.startWeightSetAt } : {}),
    notes: '',
  }
}

// ---------- Pläne ----------

export async function createPlan(name: string, db: SzaneGymDB = defaultDb): Promise<Plan> {
  const now = Date.now()
  const plan: Plan = { id: newId(), name: name.trim() || 'Neuer Plan', createdAt: now, updatedAt: now }
  await db.plans.add(plan)
  // Der erste Plan wird automatisch aktiv
  const { activePlanId } = await getSettings(db)
  if (!activePlanId || !(await db.plans.get(activePlanId))) await setSetting('activePlanId', plan.id, db)
  return plan
}

export async function touchPlan(planId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.plans.update(planId, { updatedAt: Date.now() })
}

export async function renamePlan(planId: string, name: string, db: SzaneGymDB = defaultDb): Promise<void> {
  const trimmed = name.trim()
  if (!trimmed) return
  await db.plans.update(planId, { name: trimmed, updatedAt: Date.now() })
}

export async function setActivePlan(planId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await setSetting('activePlanId', planId, db)
}

/** Löscht Plan inkl. Tage und Übungen. Vergangene Trainings bleiben erhalten (sie sind Momentaufnahmen). */
export async function deletePlan(planId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', [db.plans, db.planDays, db.planExercises, db.settings], async () => {
    const dayIds = (await db.planDays.where('planId').equals(planId).primaryKeys()) as string[]
    await db.planExercises.where('planDayId').anyOf(dayIds).delete()
    await db.planDays.bulkDelete(dayIds)
    await db.plans.delete(planId)
    const { activePlanId } = await getSettings(db)
    if (activePlanId === planId) {
      const next = await db.plans.orderBy('updatedAt').last()
      if (next) await setSetting('activePlanId', next.id, db)
      else await db.settings.delete('activePlanId')
    }
  })
}

export async function duplicatePlan(planId: string, db: SzaneGymDB = defaultDb): Promise<Plan> {
  return db.transaction('rw', [db.plans, db.planDays, db.planExercises, db.settings], async () => {
    const original = await db.plans.get(planId)
    if (!original) throw new Error('Plan nicht gefunden')
    const now = Date.now()
    const copy: Plan = {
      id: newId(),
      name: await uniquePlanName(`${original.name} (Kopie)`, db),
      createdAt: now,
      updatedAt: now,
    }
    await db.plans.add(copy)
    const days = await getDays(planId, db)
    for (const day of days) {
      const newDayId = newId()
      await db.planDays.add({ ...day, id: newDayId, planId: copy.id })
      const exercises = await getDayExercises(day.id, db)
      await db.planExercises.bulkAdd(exercises.map((e) => ({ ...e, id: newId(), planDayId: newDayId })))
    }
    return copy
  })
}

/** Hängt " 2", " 3" … an, falls der Name schon existiert. */
export async function uniquePlanName(name: string, db: SzaneGymDB = defaultDb, ignoreId?: string): Promise<string> {
  const taken = new Set(
    (await db.plans.toArray()).filter((p) => p.id !== ignoreId).map((p) => p.name.toLowerCase()),
  )
  if (!taken.has(name.toLowerCase())) return name
  for (let i = 2; ; i++) {
    const candidate = `${name} ${i}`
    if (!taken.has(candidate.toLowerCase())) return candidate
  }
}

// ---------- Trainingstage ----------

export function getDays(planId: string, db: SzaneGymDB = defaultDb): Promise<PlanDay[]> {
  return db.planDays.where('[planId+orderIndex]').between([planId, -Infinity], [planId, Infinity]).toArray()
}

export async function addDay(planId: string, name: string, db: SzaneGymDB = defaultDb): Promise<PlanDay> {
  const days = await getDays(planId, db)
  const day: PlanDay = {
    id: newId(),
    planId,
    name: name.trim() || `Tag ${days.length + 1}`,
    orderIndex: days.length,
  }
  await db.planDays.add(day)
  await touchPlan(planId, db)
  return day
}

export async function renameDay(dayId: string, name: string, db: SzaneGymDB = defaultDb): Promise<void> {
  const trimmed = name.trim()
  const day = await db.planDays.get(dayId)
  if (!trimmed || !day) return
  await db.planDays.update(dayId, { name: trimmed })
  await touchPlan(day.planId, db)
}

/** Eigenes Kürzel setzen (max. 3 Zeichen); leer = wieder automatisch */
export async function setDayShortLabel(dayId: string, label: string, db: SzaneGymDB = defaultDb): Promise<void> {
  const day = await db.planDays.get(dayId)
  if (!day) return
  const shortLabel = label.trim().toUpperCase().slice(0, 3) || undefined
  await db.planDays.update(dayId, { shortLabel })
  await touchPlan(day.planId, db)
}

/** Schriftfarbe des Kürzels setzen (Hex); undefined = Standard */
/** Symbol des Trainingstags setzen bzw. mit undefined entfernen */
export async function setDayIcon(dayId: string, icon: string | undefined, db: SzaneGymDB = defaultDb): Promise<void> {
  const day = await db.planDays.get(dayId)
  if (!day) return
  await db.planDays.update(dayId, { icon })
  await touchPlan(day.planId, db)
}

export async function setDayLabelColor(dayId: string, color: string | undefined, db: SzaneGymDB = defaultDb): Promise<void> {
  const day = await db.planDays.get(dayId)
  if (!day) return
  await db.planDays.update(dayId, { labelColor: color })
  await touchPlan(day.planId, db)
}

/**
 * Trainingstag mit allen Übungen (inkl. Sätze, Wdh., Pausen, Gewichte) in einen Plan kopieren – denselben oder einen anderen.
 * Im selben Plan heißt die Kopie „… (Kopie)“ und bekommt Kürzel/Farbe nicht mit; in einem anderen Plan bleibt alles gleich.
 * Der Name wird im Zielplan eindeutig gemacht. Die Kopie kommt ans Ende der Tage.
 */
export async function copyDay(dayId: string, targetPlanId: string, db: SzaneGymDB = defaultDb): Promise<PlanDay> {
  return db.transaction('rw', [db.plans, db.planDays, db.planExercises], async () => {
    const source = await db.planDays.get(dayId)
    if (!source) throw new Error('Trainingstag nicht gefunden')
    if (!(await db.plans.get(targetPlanId))) throw new Error('Plan nicht gefunden')
    const samePlan = source.planId === targetPlanId
    const targetDays = await getDays(targetPlanId, db)
    const taken = new Set(targetDays.map((d) => d.name.toLowerCase()))
    let name = samePlan ? `${source.name} (Kopie)` : source.name
    for (let i = 2; taken.has(name.toLowerCase()); i++) name = `${samePlan ? `${source.name} (Kopie)` : source.name} ${i}`
    const copy: PlanDay = {
      id: newId(),
      planId: targetPlanId,
      name,
      orderIndex: targetDays.length,
      ...(samePlan ? {} : { shortLabel: source.shortLabel, labelColor: source.labelColor }),
      // Der Fokus bleibt auch bei einer Kopie im selben Plan derselbe
      ...(source.icon ? { icon: source.icon } : {}),
    }
    await db.planDays.add(copy)
    const exercises = await getDayExercises(dayId, db)
    await db.planExercises.bulkAdd(exercises.map((e) => ({ ...e, id: newId(), planDayId: copy.id })))
    await touchPlan(targetPlanId, db)
    return copy
  })
}

export async function deleteDay(dayId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', [db.plans, db.planDays, db.planExercises], async () => {
    const day = await db.planDays.get(dayId)
    if (!day) return
    await db.planExercises.where('planDayId').equals(dayId).delete()
    await db.planDays.delete(dayId)
    await reindex(db.planDays, await getDays(day.planId, db))
    await touchPlan(day.planId, db)
  })
}

export async function reorderDays(planId: string, orderedIds: string[], db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', [db.plans, db.planDays], async () => {
    await Promise.all(orderedIds.map((id, i) => db.planDays.update(id, { orderIndex: i })))
    await touchPlan(planId, db)
  })
}

// ---------- Übungen im Tag ----------

export function getDayExercises(dayId: string, db: SzaneGymDB = defaultDb): Promise<PlanExercise[]> {
  return db.planExercises.where('[planDayId+orderIndex]').between([dayId, -Infinity], [dayId, Infinity]).toArray()
}

export async function addExerciseToDay(
  dayId: string,
  exercise: Exercise,
  db: SzaneGymDB = defaultDb,
): Promise<PlanExercise> {
  const day = await db.planDays.get(dayId)
  if (!day) throw new Error('Trainingstag nicht gefunden')
  const existing = await getDayExercises(dayId, db)
  const pe: PlanExercise = {
    id: newId(),
    planDayId: dayId,
    orderIndex: existing.length,
    ...(await defaultPlanExercise(exercise, db)),
  }
  await db.planExercises.add(pe)
  await touchPlan(day.planId, db)
  return pe
}

/**
 * Planübung ändern. Gewichtsschritt, Gerät und Gewicht gehören zur Übung, nicht zum Trainingstag, und gelten deshalb sofort
 * für alle Tage mit dieser Übung (das Gewicht nur bei gleichem Gerät und überschneidendem Wdh.-Bereich).
 */
export async function updatePlanExercise(
  id: string,
  changes: Partial<Omit<PlanExercise, 'id' | 'planDayId'>>,
  db: SzaneGymDB = defaultDb,
): Promise<void> {
  const pe = await db.planExercises.get(id)
  if (!pe) return
  await db.transaction('rw', db.planExercises, async () => {
    await db.planExercises.update(id, changes)
    const next = { ...pe, ...changes }
    const shared: Partial<PlanExercise> = {}
    if ('weightStep' in changes) shared.weightStep = next.weightStep
    if ('machineId' in changes) shared.machineId = next.machineId
    // Anderes Gerät: Ein von Hand gesetztes Gewicht galt fürs alte
    if (pe.machineId && next.machineId && next.machineId !== pe.machineId && !('startWeight' in changes)) {
      shared.startWeightSetAt = undefined
      await db.planExercises.update(id, { startWeightSetAt: undefined })
    }
    const weight: Partial<PlanExercise> = 'startWeight' in changes ? { startWeight: next.startWeight, startWeightSetAt: next.startWeightSetAt } : {}
    if (Object.keys({ ...shared, ...weight }).length === 0) return
    for (const other of await db.planExercises.where('exerciseId').equals(pe.exerciseId).toArray()) {
      if (other.id === id) continue
      const machineId = 'machineId' in shared ? shared.machineId : other.machineId
      await db.planExercises.update(other.id, { ...shared, ...(machineId === next.machineId && rangesOverlap(other, next) ? weight : {}) })
    }
  })
  if (changes.machineId) await adoptSeatHeight(pe.exerciseId, changes.machineId, db)
  const day = await db.planDays.get(pe.planDayId)
  if (day) await touchPlan(day.planId, db)
}

/**
 * Altbestand angleichen (vor 0.41.0 galten Gerät und Handgewicht nur je Trainingstag): Fehlt an einem Tag das Gerät, kommt es
 * von den anderen Tagen, sofern dort nur eines steht. Ein von Hand gesetztes Gewicht gilt überall, das neueste gewinnt.
 */
export async function alignSharedValues(db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', [db.planExercises, db.machines, db.settings], async () => {
    const groups = new Map<string, PlanExercise[]>()
    for (const pe of await db.planExercises.toArray()) groups.set(pe.exerciseId, [...(groups.get(pe.exerciseId) ?? []), pe])
    const machines = new Set(await db.machines.toCollection().primaryKeys())
    for (const pes of groups.values()) {
      if (pes.length < 2) continue
      const used = [...new Set(pes.map((pe) => pe.machineId).filter((id) => id && machines.has(id)))]
      for (const pe of pes) {
        if (used.length === 1 && !pe.machineId) {
          pe.machineId = used[0]
          await db.planExercises.update(pe.id, { machineId: pe.machineId })
          await adoptSeatHeight(pe.exerciseId, used[0]!, db)
        }
      }
      const byHand = pes.filter((pe) => pe.startWeight != null && pe.startWeightSetAt).sort((a, b) => b.startWeightSetAt! - a.startWeightSetAt!)
      for (const pe of pes) {
        const newest = byHand.find((x) => x.machineId === pe.machineId && rangesOverlap(x, pe))
        if (newest && newest.startWeightSetAt! > (pe.startWeightSetAt ?? 0)) await db.planExercises.update(pe.id, { startWeight: newest.startWeight, startWeightSetAt: newest.startWeightSetAt })
      }
    }
  })
}

/**
 * Übung im Plan durch eine andere ersetzen (z. B. Seitheben Kabel → Maschine).
 * Platz in der Reihenfolge, Sätze, Wdh.-Bereich, Pause, Aufwärmsätze, Ziel-RIR und Auslöser bleiben erhalten.
 * Zurückgesetzt werden, was zur alten Übung gehörte: Startgewicht, Gewichte je Satz, Notiz und Gewichtsschritt (→ Standard des neuen Geräts).
 * Wechselt die Art (Wiederholungen ↔ Halten in Sekunden), gelten komplett die Standardwerte der neuen Übung.
 * Bereits absolvierte Trainings bleiben unverändert bei der alten Übung.
 */
export async function swapPlanExercise(id: string, exercise: Exercise, db: SzaneGymDB = defaultDb): Promise<PlanExercise> {
  return db.transaction('rw', [db.plans, db.planDays, db.planExercises, db.exercises, db.settings], async () => {
    const old = await db.planExercises.get(id)
    if (!old) throw new Error('Übung im Plan nicht gefunden')
    const oldExercise = await db.exercises.get(old.exerciseId)
    const base = await defaultPlanExercise(exercise, db)
    const typeChanged = (oldExercise?.type === 'time') !== (exercise.type === 'time')
    const next: PlanExercise = typeChanged
      ? { id: old.id, planDayId: old.planDayId, orderIndex: old.orderIndex, supersetGroup: old.supersetGroup, ...base }
      : {
          ...old,
          exerciseId: exercise.id,
          weightStep: base.weightStep,
          notes: '',
          startWeight: rangesOverlap(old, base) ? base.startWeight : undefined,
          startWeightSetAt: rangesOverlap(old, base) ? base.startWeightSetAt : undefined,
          machineId: base.machineId,
          setPlans: old.setPlans?.map(({ repMin, repMax }) => ({ repMin, repMax })),
        }
    await db.planExercises.put(next)
    const day = await db.planDays.get(old.planDayId)
    if (day) await touchPlan(day.planId, db)
    return next
  })
}

export async function removePlanExercise(id: string, db: SzaneGymDB = defaultDb): Promise<PlanExercise | undefined> {
  return db.transaction('rw', [db.plans, db.planDays, db.planExercises], async () => {
    const pe = await db.planExercises.get(id)
    if (!pe) return undefined
    await db.planExercises.delete(id)
    await reindex(db.planExercises, await getDayExercises(pe.planDayId, db))
    const day = await db.planDays.get(pe.planDayId)
    if (day) await touchPlan(day.planId, db)
    return pe
  })
}

/** „Rückgängig“ nach removePlanExercise: gleiche Übung mit allen Einstellungen wieder an ihre alte Stelle */
export async function restorePlanExercise(pe: PlanExercise, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', [db.plans, db.planDays, db.planExercises], async () => {
    const day = await db.planDays.get(pe.planDayId)
    if (!day) throw new Error('Den Trainingstag gibt es nicht mehr.')
    const list = await getDayExercises(pe.planDayId, db)
    await db.planExercises.put(pe)
    await reindex(db.planExercises, [...list.slice(0, pe.orderIndex), pe, ...list.slice(pe.orderIndex)])
    await touchPlan(day.planId, db)
  })
}

export async function reorderDayExercises(
  dayId: string,
  orderedIds: string[],
  db: SzaneGymDB = defaultDb,
): Promise<void> {
  await db.transaction('rw', [db.plans, db.planDays, db.planExercises], async () => {
    await Promise.all(orderedIds.map((id, i) => db.planExercises.update(id, { orderIndex: i })))
    const day = await db.planDays.get(dayId)
    if (day) await touchPlan(day.planId, db)
  })
}

// ---------- Nächster Trainingstag ----------

/**
 * Der nächste Tag im Plan: der nach dem zuletzt trainierten Tag dieses Plans, sonst der erste.
 * (Wird in Phase 2 mit echten Trainings gefüllt.)
 */
export async function nextPlanDay(planId: string, db: SzaneGymDB = defaultDb): Promise<PlanDay | undefined> {
  const days = await getDays(planId, db)
  if (days.length === 0) return undefined
  const dayIds = new Set(days.map((d) => d.id))
  const workouts = await db.workouts.orderBy('startedAt').reverse().toArray()
  const last = workouts.find((w) => w.endedAt && w.planDayId && dayIds.has(w.planDayId))
  if (!last) return days[0]
  const idx = days.findIndex((d) => d.id === last.planDayId)
  return days[(idx + 1) % days.length]
}

// ---------- intern ----------

async function reindex<T extends { id: string; orderIndex: number }>(
  table: { update: (id: string, changes: { orderIndex: number }) => Promise<number> },
  rows: T[],
): Promise<void> {
  await Promise.all(rows.map((r, i) => (r.orderIndex === i ? undefined : table.update(r.id, { orderIndex: i }))))
}

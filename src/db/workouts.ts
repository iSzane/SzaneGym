// Live-Training (Gym-Modus) – KONZEPT.md Kap. 3.1 C. Jeder Satz wird sofort gespeichert.
import { loadSteps, nearestStep, stepDown } from '@/domain/machines'
import type { SzaneGymDB } from './db'
import { db as defaultDb } from './db'
import type { Exercise, PersonalRecord, PlanExercise, SetPlan, Workout, WorkoutExercise, WorkoutSet } from './types'
import { assignMachine } from './machines'
import { alignSharedValues, defaultPlanExercise, getDayExercises, knownPlanExercise } from './plans'
import { newId } from '@/lib/id'
import { getSettings } from './settings'
import { dismissedSuggestion, e1rm, rangesOverlap, suggestNext, type PerformedSet, type ProgressionParams, type Suggestion } from '@/domain/progression'
import { bodyweightAt, effectiveLoad, loadKind, warmupTargets, type LoadKind } from '@/domain/load'
import { bestE1rm, estimateStartWeight, type StartSource } from '@/domain/startWeight'

export interface ExerciseSession {
  workout: Workout
  sets: PerformedSet[]
  /** Planübung und Wdh.-Bereich, unter denen trainiert wurde (Momentaufnahme) */
  planExerciseId?: string
  repMin?: number
  repMax?: number
}

/** Was zu den heutigen Vorgaben passt: gleiches Gerät und ein Wdh.-Bereich, der sich mit dem heutigen überschneidet */
interface HistoryFit {
  machineId?: string
  range?: { repMin: number; repMax: number }
}

/**
 * Einträge am selben Gerät (neueste zuerst). Ältere Einträge ohne Gerät gehören zum nächstjüngeren mit Gerät – das wurde
 * oft erst später zugeordnet. Inzwischen gelöschte Geräte zählen wie „ohne Gerät“.
 */
async function onMachine(wes: WorkoutExercise[], machineId: string | undefined, db: SzaneGymDB): Promise<WorkoutExercise[]> {
  if (!machineId) return wes
  const known = new Set(await db.machines.toCollection().primaryKeys())
  let current = machineId
  return wes.filter((we) => {
    if (we.machineId && known.has(we.machineId)) current = we.machineId
    return current === machineId
  })
}

/** Abgeschlossene Trainings einer Übung, neueste zuerst – nur erledigte Arbeitssätze. */
export async function exerciseHistory(
  exerciseId: string,
  db: SzaneGymDB = defaultDb,
  opts: { before?: number; limit?: number; planDayId?: string; fit?: HistoryFit } = {},
): Promise<ExerciseSession[]> {
  const wes = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray()
  if (wes.length === 0) return []
  const workouts = await db.workouts.bulkGet([...new Set(wes.map((w) => w.workoutId))])
  const byId = new Map(workouts.filter((w): w is Workout => !!w?.endedAt).map((w) => [w.id, w]))
  let relevant = wes
    .filter((we) => {
      const w = byId.get(we.workoutId)
      return w && (opts.before == null || w.startedAt < opts.before) && (opts.planDayId == null || w.planDayId === opts.planDayId)
    })
    .sort((a, b) => byId.get(b.workoutId)!.startedAt - byId.get(a.workoutId)!.startedAt)
  if (opts.fit) {
    const { machineId, range } = opts.fit
    relevant = (await onMachine(relevant, machineId, db)).filter((we) => !range || we.repMin == null || we.repMax == null || rangesOverlap({ repMin: we.repMin, repMax: we.repMax }, range))
  }
  const result: ExerciseSession[] = []
  for (const we of relevant) {
    const sets = (await db.workoutSets.where('workoutExerciseId').equals(we.id).sortBy('orderIndex'))
      .filter((s) => s.completedAt && s.setType === 'working' && s.actualReps != null)
      .map((s) => ({ weight: s.actualWeight ?? 0, reps: s.actualReps!, rir: s.rir, ...(s.fixedWeight ? { fixed: true } : {}) }))
    if (!sets.length) continue
    // Kommt die Übung in einem Training mehrfach vor, ist das trotzdem EIN Training (Sätze in Reihenfolge der Übungen)
    const same = result.find((r) => r.workout.id === we.workoutId)
    if (same) {
      const sorted = relevant.filter((x) => x.workoutId === we.workoutId).sort((a, b) => a.orderIndex - b.orderIndex)
      same.sets = sorted[0]?.id === we.id ? [...sets, ...same.sets] : [...same.sets, ...sets]
      continue
    }
    // Trainings ohne erledigten Arbeitssatz (z. B. nur Aufwärmsätze) zählen nicht – das Limit gilt erst danach
    if (result.length >= (opts.limit ?? Infinity)) break
    result.push({ workout: byId.get(we.workoutId)!, sets, planExerciseId: we.planExerciseId, repMin: we.repMin, repMax: we.repMax })
  }
  return result
}

export function progressionParams(
  pe: Pick<PlanExercise, 'sets' | 'repMin' | 'repMax' | 'targetRir' | 'weightStep' | 'startWeight' | 'setPlans'>,
): ProgressionParams {
  return {
    sets: pe.sets,
    repMin: pe.repMin,
    repMax: pe.repMax,
    targetRir: pe.targetRir,
    weightStep: pe.weightStep,
    startWeight: pe.startWeight,
    setPlans: pe.setPlans,
  }
}

/** Alle Satzgewichte im Plan fest vorgegeben → es gibt nichts automatisch zu steigern */
const allWeightsFixed = (setPlans: SetPlan[] | undefined): setPlans is SetPlan[] => !!setPlans?.length && setPlans.every((s) => s.weight != null)

/** Empfehlungen aus: statt eines Vorschlags dasselbe Gewicht und dieselben Wdh. wie zuletzt, ohne Hinweise */
export function plainSuggestion(s: Suggestion, last: PerformedSet[], sets: number): Suggestion {
  if (s.type === 'first' || last.length === 0) return s
  const lastReps = (i: number) => last[i]?.reps ?? last[last.length - 1]!.reps
  return { type: 'first', weight: s.previousWeight, targetReps: Array.from({ length: sets }, (_, i) => lastReps(i)) }
}

/**
 * Von Hand eingestelltes Gewicht (Plan → Tag → Übung) gilt fürs nächste Training,
 * wenn es nach dem letzten Training dieser Übung eingestellt wurde. Danach rechnet die Progression von dort weiter.
 */
export function applyManualWeight(
  s: Suggestion,
  spec: Pick<PlanExercise, 'startWeight' | 'startWeightSetAt' | 'sets' | 'repMin'>,
  lastAt: number | undefined,
): Suggestion {
  if (s.type === 'first' || spec.startWeight == null || !spec.startWeightSetAt) return s
  if (lastAt != null && spec.startWeightSetAt < lastAt) return s
  if (Math.abs((s.weight ?? 0) - spec.startWeight) < 1e-9) return s
  return { type: 'hold', weight: spec.startWeight || undefined, previousWeight: s.previousWeight, targetReps: Array.from({ length: spec.sets }, () => spec.repMin) }
}

/** Gewichtsstufen des Geräts (undefined = freie Schritte) */
export async function machineWeights(machineId: string | undefined, db: SzaneGymDB = defaultDb, kind?: LoadKind): Promise<number[] | undefined> {
  if (!machineId) return undefined
  const machine = await db.machines.get(machineId)
  const weights = machine && loadSteps(machine.weights, machine.addOns, kind === 'bodyweight')
  return weights && weights.length > 1 ? weights : undefined
}

/** Übungsart und Körpergewicht zum Zeitpunkt `at` – für Vorschläge und Auswertungen */
export interface LoadContext {
  kind: LoadKind
  bodyweight: number | undefined
}

export async function loadContext(exercise: Exercise | undefined, at: number, db: SzaneGymDB = defaultDb): Promise<LoadContext> {
  const kind = loadKind(exercise)
  const bodyweight = kind === 'bodyweight' ? bodyweightAt(await db.bodyEntries.toArray(), at) : undefined
  return { kind, bodyweight }
}

/** Zusätzliche Progressions-Parameter je Übungsart */
export function kindParams(ctx: LoadContext): Partial<ProgressionParams> {
  if (ctx.kind === 'time') return { repStep: 5 }
  if (ctx.kind === 'bodyweight') return { loadOffset: ctx.bodyweight ?? 0 }
  return {}
}

/**
 * Startgewicht für eine noch nie trainierte Gewichtsübung, geschätzt aus ähnlichen Übungen (gleicher Hauptmuskel).
 * undefined, wenn es nichts Vergleichbares gibt.
 */
export async function estimateStartFor(
  exercise: Exercise | undefined,
  spec: Pick<PlanExercise, 'repMax' | 'targetRir' | 'weightStep'>,
  before: number,
  db: SzaneGymDB = defaultDb,
): Promise<number | undefined> {
  if (!exercise || loadKind(exercise) !== 'weight') return undefined
  const similar = await db.exercises.where('primaryMuscle').equals(exercise.primaryMuscle).toArray()
  const sources: StartSource[] = []
  for (const other of similar) {
    if (other.id === exercise.id || loadKind(other) !== 'weight') continue
    const [last] = await exerciseHistory(other.id, db, { before, limit: 1 })
    if (last) sources.push({ equipment: other.equipment, category: other.category, primaryMuscle: other.primaryMuscle, e1rm: bestE1rm(last.sets) })
  }
  return estimateStartWeight({ equipment: exercise.equipment, category: exercise.category, primaryMuscle: exercise.primaryMuscle, repMax: spec.repMax, targetRir: spec.targetRir, weightStep: spec.weightStep }, sources)
}

type SuggestionSpec = Pick<PlanExercise, 'exerciseId' | 'sets' | 'repMin' | 'repMax' | 'targetRir' | 'weightStep' | 'startWeight' | 'startWeightSetAt' | 'setPlans' | 'machineId'> & { id?: string }

type BasisSpec = Pick<SuggestionSpec, 'id' | 'exerciseId' | 'repMin' | 'repMax' | 'machineId'>

/**
 * Die Trainings, auf denen das Ziel einer Übung beruht (neueste zuerst): alle Trainingstage zusammen, am selben Gerät und
 * mit überschneidendem Wdh.-Bereich. Sätze von einem anderen Trainingstag bringen dessen Wdh.-Bereich mit.
 */
export async function progressionBasis(spec: BasisSpec, kind: LoadKind, db: SzaneGymDB = defaultDb, opts: { before?: number; limit?: number } = {}): Promise<{ sessions: ExerciseSession[]; lastPlannedSets?: number }> {
  const range = kind === 'weight' ? { repMin: spec.repMin, repMax: spec.repMax } : undefined
  const sessions = await exerciseHistory(spec.exerciseId, db, { ...opts, fit: { machineId: spec.machineId, range } })
  let lastPlannedSets: number | undefined
  const own = await Promise.all(
    sessions.map(async (s, n): Promise<ExerciseSession> => {
      if (s.planExerciseId === spec.id && spec.id != null) return s
      const pe = s.planExerciseId ? await db.planExercises.get(s.planExerciseId) : undefined
      const plans = pe?.exerciseId === spec.exerciseId ? pe.setPlans : undefined
      if (n === 0 && pe?.exerciseId === spec.exerciseId) lastPlannedSets = Math.max(1, pe.sets - (plans ?? []).filter((x) => x.weight != null).length)
      if (s.repMin == null || s.repMax == null) return s
      return { ...s, sets: s.sets.map((x, i) => ({ ...x, repMin: plans?.[i]?.repMin ?? s.repMin, repMax: plans?.[i]?.repMax ?? s.repMax })) }
    }),
  )
  return { sessions: own, lastPlannedSets }
}

/** Gewicht für einen Wdh.-Bereich, in dem die Übung noch nie trainiert wurde – umgerechnet aus dem letzten Training (geschätztes 1RM), abgerundet */
function convertWeight(session: ExerciseSession, spec: SuggestionSpec, weightSteps: number[] | undefined): number | undefined {
  const target = bestE1rm(session.sets) / (1 + (spec.repMax + spec.targetRir) / 30)
  if (weightSteps) return weightSteps.includes(target) ? target : (stepDown(weightSteps, target) ?? weightSteps[0])
  const step = spec.weightStep > 0 ? spec.weightStep : 2.5
  const rounded = Math.floor(target / step + 1e-9) * step
  return rounded > 0 ? Math.round(rounded * 100) / 100 : undefined
}

/**
 * Vorschlag fürs nächste Training einer Übung – die eine Stelle für Vorschau, Trainingsstart und Plangewicht:
 * Verlauf (alle Trainingstage) → Progression → (Empfehlungen aus: wie zuletzt) → von Hand eingestelltes Gewicht.
 */
async function nextSuggestionFor(exercise: Exercise | undefined, spec: SuggestionSpec, at: number, db: SzaneGymDB, before?: number, fallbackSteps?: number[]) {
  const ctx = await loadContext(exercise, at, db)
  const { sessions, lastPlannedSets } = await progressionBasis(spec, ctx.kind, db, { before, limit: 2 })
  const [last, beforeLast] = sessions
  const weightSteps = (await machineWeights(spec.machineId, db, ctx.kind)) ?? (fallbackSteps && fallbackSteps.length > 1 ? fallbackSteps : undefined)
  const params = { ...progressionParams(spec), ...kindParams(ctx), weightSteps, lastPlannedSets }
  if (!last) {
    const manual = spec.startWeightSetAt != null && spec.startWeight != null
    // Schon trainiert, aber an einem anderen Gerät oder in einem ganz anderen Wdh.-Bereich
    const [sameMachine] = await exerciseHistory(spec.exerciseId, db, { before, limit: 1, fit: { machineId: spec.machineId } })
    const known = !!sameMachine || (await exerciseHistory(spec.exerciseId, db, { before, limit: 1 })).length > 0
    const converted = !manual && sameMachine ? convertWeight(sameMachine, spec, weightSteps) : undefined
    const suggestion = suggestNext([], [], { ...params, startWeight: known && !manual ? converted : spec.startWeight })
    // Von Hand eingestellt heißt: genau dieses Gewicht, nicht die nächste Gerätestufe
    if (manual) suggestion.weight = spec.startWeight
    return { last, known, converted: converted != null, ctx, weightSteps, suggestion }
  }
  let suggestion = suggestNext(last.sets, beforeLast?.sets ?? [], params)
  if ((await getSettings(db)).showSuggestions === false) suggestion = plainSuggestion(suggestion, last.sets, spec.sets)
  suggestion = applyManualWeight(suggestion, spec, last.workout.startedAt)
  return { last, known: true, converted: false, ctx, weightSteps, suggestion }
}

/** Noch nie trainiert und kein Gewicht im Plan: Startgewicht aus ähnlichen Übungen schätzen (undefined = nichts zu schätzen) */
async function withEstimatedStart(s: Suggestion, exercise: Exercise | undefined, spec: SuggestionSpec, at: number, weightSteps: number[] | undefined, db: SzaneGymDB): Promise<Suggestion | undefined> {
  if (s.type !== 'first' || s.weight != null) return undefined
  const est = await estimateStartFor(exercise, spec, at, db)
  return est == null ? undefined : { ...s, weight: weightSteps ? nearestStep(weightSteps, est) : est }
}

export interface PlannedExercise {
  pe: PlanExercise
  exercise: Exercise | undefined
  suggestion: Suggestion
  last: PerformedSet[]
}

/** Vorschläge für alle Übungen eines Trainingstags (für „Heute dran“ und den Trainingsstart). */
export async function planDaySuggestions(planDayId: string, db: SzaneGymDB = defaultDb): Promise<PlannedExercise[]> {
  const pes = await getDayExercises(planDayId, db)
  const exs = await db.exercises.bulkGet(pes.map((p) => p.exerciseId))
  return Promise.all(
    pes.map(async (pe, i) => {
      const next = await nextSuggestionFor(exs[i], pe, Date.now(), db)
      let suggestion = (await withEstimatedStart(next.suggestion, exs[i], pe, Date.now(), next.weightSteps, db)) ?? next.suggestion
      // Feste Gewichte je Satz: zeigen, was wirklich ansteht, statt einer Steigerung, die nicht kommt
      if (allWeightsFixed(pe.setPlans)) suggestion = { type: 'hold', weight: pe.setPlans[0]!.weight, targetReps: pe.setPlans.map((s) => s.repMax) }
      return { pe, exercise: exs[i], suggestion, last: next.last?.sets ?? [] }
    }),
  )
}

export async function getRunningWorkout(db: SzaneGymDB = defaultDb): Promise<Workout | undefined> {
  return db.workouts.filter((w) => w.endedAt == null).first()
}

/** Plan-Vorgaben einer Übung (aus dem Plan oder Standardwerte) */
type ExerciseSpec = Pick<
  PlanExercise,
  'exerciseId' | 'sets' | 'repMin' | 'repMax' | 'targetRir' | 'restSeconds' | 'weightStep' | 'notes' | 'startWeight' | 'supersetGroup' | 'warmupSets' | 'setPlans'
> & Partial<Pick<PlanExercise, 'machineId' | 'startWeightSetAt' | 'id'>>

/** Baut Übung + Sätze für ein Training inkl. Vorschlag aus der Historie. */
async function buildWorkoutExercise(
  workoutId: string,
  orderIndex: number,
  spec: ExerciseSpec,
  planExerciseId: string | undefined,
  before: number,
  db: SzaneGymDB,
): Promise<{ we: WorkoutExercise; sets: WorkoutSet[] }> {
  const exercise = await db.exercises.get(spec.exerciseId)
  const next = await nextSuggestionFor(exercise, { ...spec, id: spec.id ?? planExerciseId }, before, db, before)
  const { ctx, weightSteps } = next
  const estimate = await withEstimatedStart(next.suggestion, exercise, spec, before, weightSteps, db)
  const suggestion = estimate ?? next.suggestion
  const estimatedStart = estimate || next.converted ? true : undefined
  const weId = newId()
  const we: WorkoutExercise = {
    id: weId,
    workoutId,
    exerciseId: spec.exerciseId,
    planExerciseId,
    orderIndex,
    supersetGroup: spec.supersetGroup,
    notes: spec.notes,
    suggestionType: suggestion.type === 'first' ? undefined : suggestion.type,
    suggestionAccepted: suggestion.type === 'weight_up' || suggestion.type === 'weight_down' ? true : undefined,
    suggestionWeight: suggestion.weight,
    suggestionReason: suggestion.reason,
    previousWeight: suggestion.previousWeight,
    estimatedStart,
    repMin: spec.repMin,
    repMax: spec.repMax,
    targetRir: spec.targetRir,
    restSeconds: spec.restSeconds,
    weightStep: spec.weightStep,
    weightSteps,
    machineId: spec.machineId,
  }
  // Maßgeblich ist das Gewicht des ersten Arbeitssatzes – auch wenn es je Satz fest vorgegeben ist
  const firstWeight = spec.setPlans?.[0]?.weight ?? suggestion.weight
  const warmups: WorkoutSet[] = warmupTargets(spec.warmupSets ?? 0, firstWeight, ctx.kind, spec.weightStep, weightSteps).map((t, j) => ({
    id: newId(),
    workoutExerciseId: weId,
    orderIndex: j,
    setType: 'warmup',
    targetWeight: t.weight,
    targetReps: t.reps,
  }))
  // Einzelvorgaben je Satz: festes Gewicht und Wdh.-Ziel am oberen Ende des Bereichs; ohne Gewicht gilt der Vorschlag
  const plans = spec.setPlans
  const working: WorkoutSet[] = suggestion.targetReps.map((reps, j) => {
    const sp = plans?.[j]
    return {
      id: newId(),
      workoutExerciseId: weId,
      orderIndex: warmups.length + j,
      setType: 'working',
      targetWeight: sp?.weight ?? suggestion.weight,
      ...(sp?.weight != null ? { fixedWeight: true } : {}),
      targetReps: sp ? (sp.weight != null ? sp.repMax : Math.min(sp.repMax, Math.max(sp.repMin, reps))) : reps,
    }
  })
  // Sind alle Gewichte fest vorgegeben, passt ein automatischer Gewichtsvorschlag nicht mehr
  if (allWeightsFixed(plans)) {
    we.suggestionType = undefined
    we.suggestionAccepted = undefined
  }
  // „Übernehmen“ nach „Verwerfen“ stellt genau diese Ziele wieder her (inkl. Wdh.-Bereich je Satz)
  we.suggestionReps = working.map((s) => s.targetReps!)
  const sets = [...warmups, ...working]
  return { we, sets }
}

export { knownPlanExercise }

/** Vorgaben für eine Übung, die spontan ins Training kommt: aus dem Plan, in dem sie zuletzt vorkam, sonst Standard. */
async function specForExercise(exercise: Exercise, db: SzaneGymDB): Promise<ExerciseSpec> {
  const known = await knownPlanExercise(exercise.id, db)
  if (known) return known
  return defaultPlanExercise(exercise, db)
}

let starting: Promise<Workout> | null = null

/**
 * Startet ein Training für den Tag – läuft schon eins, wird dieses zurückgegeben.
 * Doppeltes Antippen startet trotzdem nur ein Training (laufender Start wird geteilt, Prüfung erneut beim Schreiben).
 */
export function startWorkout(planDayId: string, db: SzaneGymDB = defaultDb): Promise<Workout> {
  if (!starting) starting = startWorkoutOnce(planDayId, db).finally(() => (starting = null))
  return starting
}

async function startWorkoutOnce(planDayId: string, db: SzaneGymDB): Promise<Workout> {
  const running = await getRunningWorkout(db)
  if (running) return running
  const day = await db.planDays.get(planDayId)
  if (!day) throw new Error('Trainingstag nicht gefunden')
  const pes = await getDayExercises(planDayId, db)

  const workout: Workout = { id: newId(), planDayId, name: day.name, startedAt: Date.now(), notes: '' }
  const wes: WorkoutExercise[] = []
  const sets: WorkoutSet[] = []
  for (const [i, pe] of pes.entries()) {
    const built = await buildWorkoutExercise(workout.id, i, pe, pe.id, workout.startedAt, db)
    wes.push(built.we)
    sets.push(...built.sets)
  }

  return db.transaction('rw', [db.workouts, db.workoutExercises, db.workoutSets], async () => {
    // Inzwischen anderswo gestartet (z. B. zweites Fenster)? Dann das laufende nehmen
    const other = await db.workouts.filter((w) => w.endedAt == null).first()
    if (other) return other
    await db.workouts.add(workout)
    await db.workoutExercises.bulkAdd(wes)
    await db.workoutSets.bulkAdd(sets)
    return workout
  })
}

/** Übung spontan ans Ende des laufenden Trainings hängen. */
export async function addExerciseToWorkout(workoutId: string, exerciseId: string, db: SzaneGymDB = defaultDb): Promise<WorkoutExercise> {
  const [workout, exercise] = await Promise.all([db.workouts.get(workoutId), db.exercises.get(exerciseId)])
  if (!workout || !exercise) throw new Error('Training oder Übung nicht gefunden')
  const existing = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
  const next = Math.max(-1, ...existing.map((w) => w.orderIndex)) + 1
  const spec = await specForExercise(exercise, db)
  const { we, sets } = await buildWorkoutExercise(workoutId, next, { ...spec, exerciseId, supersetGroup: undefined, notes: '' }, undefined, workout.startedAt, db)
  await db.transaction('rw', [db.workoutExercises, db.workoutSets], async () => {
    await db.workoutExercises.add(we)
    await db.workoutSets.bulkAdd(sets)
  })
  return we
}

/** Übung gegen eine andere tauschen – nur solange noch kein Satz erledigt ist. Sätze/Wdh.-Vorgaben bleiben. */
export async function swapWorkoutExercise(workoutExerciseId: string, newExerciseId: string, db: SzaneGymDB = defaultDb): Promise<WorkoutExercise> {
  const we = await db.workoutExercises.get(workoutExerciseId)
  const exercise = await db.exercises.get(newExerciseId)
  if (!we || !exercise) throw new Error('Übung nicht gefunden')
  const sets = await getExerciseSets(we.id, db)
  if (sets.some((s) => s.completedAt)) throw new Error('Es sind schon Sätze erledigt – füge die Übung stattdessen hinzu.')
  const workout = await db.workouts.get(we.workoutId)
  const base = await specForExercise(exercise, db)
  // Steht die neue Übung schon in einem Plan, gelten deren Vorgaben – nicht die der getauschten Übung
  const known = await knownPlanExercise(newExerciseId, db)
  const spec: ExerciseSpec = known
    ? { ...known, supersetGroup: we.supersetGroup, notes: '' }
    : {
    ...base,
    exerciseId: newExerciseId,
    sets: sets.filter((s) => s.setType === 'working').length || base.sets,
    repMin: we.repMin ?? base.repMin,
    repMax: we.repMax ?? base.repMax,
    restSeconds: we.restSeconds ?? base.restSeconds,
    supersetGroup: we.supersetGroup,
    warmupSets: sets.filter((s) => s.setType === 'warmup').length,
    notes: '',
  }
  const built = await buildWorkoutExercise(we.workoutId, we.orderIndex, spec, undefined, workout?.startedAt ?? Date.now(), db)
  const replaced = { ...built.we, id: we.id }
  await db.transaction('rw', [db.workoutExercises, db.workoutSets], async () => {
    await db.workoutSets.bulkDelete(sets.map((s) => s.id))
    await db.workoutExercises.put(replaced)
    await db.workoutSets.bulkAdd(built.sets.map((s) => ({ ...s, workoutExerciseId: we.id })))
  })
  return replaced
}

/** Übung als übersprungen markieren bzw. die Markierung wieder aufheben */
export async function setExerciseSkipped(workoutExerciseId: string, skipped: boolean, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.workoutExercises.update(workoutExerciseId, { skipped })
}

/** Übung aus dem laufenden Training entfernen – nur ohne erledigte Sätze. */
export async function removeWorkoutExercise(workoutExerciseId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  const sets = await getExerciseSets(workoutExerciseId, db)
  if (sets.some((s) => s.completedAt)) throw new Error('Es sind schon Sätze erledigt.')
  await db.transaction('rw', [db.workoutExercises, db.workoutSets], async () => {
    await db.workoutSets.bulkDelete(sets.map((s) => s.id))
    await db.workoutExercises.delete(workoutExerciseId)
  })
}

export interface SetInput {
  weight?: number
  reps: number
  rir?: number
}

export async function completeSet(setId: string, input: SetInput, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.workoutSets, async () => {
    const set = await db.workoutSets.get(setId)
    if (!set) return
    await db.workoutSets.update(setId, {
      actualWeight: input.weight,
      actualReps: input.reps,
      rir: input.rir,
      // Korrektur eines erledigten Satzes behält den ursprünglichen Zeitpunkt
      completedAt: set.completedAt ?? Date.now(),
      // Die Eingabe ist jetzt das Ergebnis – der Entwurf hat ausgedient
      draftWeight: undefined,
      draftReps: undefined,
      draftRir: undefined,
    })
    // Gewicht eines Arbeitssatzes geändert → für die folgenden offenen Arbeitssätze mit bisher gleichem Gewicht übernehmen.
    // Bewusst andere Satzgewichte (100/90/80) bleiben stehen. Aufwärmsätze haben eigene, steigende Gewichte –
    // ihre Änderung wirkt sich auf nichts anderes aus.
    const before = set.actualWeight ?? set.targetWeight
    if (set.setType !== 'warmup' && input.weight != null && input.weight !== before) {
      const later = await db.workoutSets.where('workoutExerciseId').equals(set.workoutExerciseId).toArray()
      await Promise.all(
        later
          .filter((s) => s.orderIndex > set.orderIndex && !s.completedAt && s.setType !== 'warmup' && (s.targetWeight == null || s.targetWeight === before))
          .map((s) => db.workoutSets.update(s.id, { targetWeight: input.weight })),
      )
    }
  })
}

/**
 * Eingabe in einem offenen Satz merken (ohne ihn abzuhaken). So bleibt z. B. „Satz 1: 20 kg“ stehen,
 * während man schon Satz 2 auf 18 kg stellt. Erledigte Sätze werden nicht angefasst.
 */
export async function saveSetDraft(
  setId: string,
  draft: { weight?: number; reps?: number; rir?: number | null },
  db: SzaneGymDB = defaultDb,
): Promise<void> {
  await db.transaction('rw', db.workoutSets, async () => {
    const set = await db.workoutSets.get(setId)
    if (!set || set.completedAt) return
    const patch: Partial<WorkoutSet> = {}
    if (draft.weight !== undefined) patch.draftWeight = draft.weight
    if (draft.reps !== undefined) patch.draftReps = draft.reps
    if (draft.rir !== undefined) {
      patch.draftRir = draft.rir ?? undefined
      // Abgewählt: auch das RIR eines wieder geöffneten Satzes gilt nicht mehr
      if (draft.rir === null) patch.rir = undefined
    }
    await db.workoutSets.update(setId, patch)
  })
}

/** Werte eines offenen Satzes. Vorrang: eigene Eingabe → bisheriges Ergebnis (wieder geöffneter Satz) → Ziel */
export function openSetValues(set: WorkoutSet): { weight?: number; reps?: number; rir?: number; entered: boolean } {
  return {
    weight: set.draftWeight ?? set.actualWeight ?? set.targetWeight,
    reps: set.draftReps ?? set.actualReps ?? set.targetReps,
    rir: set.draftRir ?? set.rir,
    entered: set.draftWeight != null || set.draftReps != null || set.actualReps != null,
  }
}

/** Erledigten Satz wieder öffnen (zum Korrigieren). */
export async function reopenSet(setId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.workoutSets.update(setId, { completedAt: undefined })
}

export async function getExerciseSets(workoutExerciseId: string, db: SzaneGymDB = defaultDb): Promise<WorkoutSet[]> {
  return db.workoutSets.where('workoutExerciseId').equals(workoutExerciseId).sortBy('orderIndex')
}

export async function addSet(workoutExerciseId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  const sets = await getExerciseSets(workoutExerciseId, db)
  const last = sets[sets.length - 1]
  await db.workoutSets.add({
    id: newId(),
    workoutExerciseId,
    orderIndex: (last?.orderIndex ?? -1) + 1,
    setType: 'working',
    targetWeight: last?.actualWeight ?? last?.targetWeight,
    targetReps: last?.targetReps,
  })
}

/** Offene Aufwärmsätze passend zu Anzahl und Arbeitsgewicht neu berechnen; erledigte bleiben, wie sie sind. */
async function refreshWarmups(weId: string, db: SzaneGymDB, workingWeight?: number) {
  const sets = await getExerciseSets(weId, db)
  const warmups = sets.filter((s) => s.setType === 'warmup')
  if (warmups.every((s) => s.completedAt)) return
  const we = await db.workoutExercises.get(weId)
  const kind = loadKind(we ? await db.exercises.get(we.exerciseId) : undefined)
  const weight = workingWeight ?? sets.find((s) => s.setType === 'working')?.targetWeight
  const targets = warmupTargets(warmups.length, weight, kind, we?.weightStep ?? 2.5, we?.weightSteps)
  await Promise.all(
    warmups.map((s, i) => (s.completedAt ? undefined : db.workoutSets.update(s.id, { targetWeight: targets[i]?.weight, targetReps: targets[i]?.reps ?? s.targetReps }))),
  )
}

/** Aufwärmsatz hinter die vorhandenen Aufwärmsätze einfügen; alle offenen werden neu verteilt (z. B. 80 % → 40 % + 80 %). */
export async function addWarmupSet(workoutExerciseId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.workoutSets, db.workoutExercises, db.exercises, async () => {
    const sets = await getExerciseSets(workoutExerciseId, db)
    const at = sets.filter((s) => s.setType === 'warmup').length
    const rest = sets.filter((s) => s.setType !== 'warmup')
    const added: WorkoutSet = { id: newId(), workoutExerciseId, orderIndex: at, setType: 'warmup', targetReps: 5 }
    const ordered = [...sets.filter((s) => s.setType === 'warmup'), added, ...rest]
    await db.workoutSets.add(added)
    await Promise.all(ordered.map((s, i) => db.workoutSets.update(s.id, { orderIndex: i })))
    await refreshWarmups(workoutExerciseId, db)
  })
}

export async function removeSet(setId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.workoutSets, db.workoutExercises, db.exercises, async () => {
    const set = await db.workoutSets.get(setId)
    await db.workoutSets.delete(setId)
    if (set?.setType === 'warmup') await refreshWarmups(set.workoutExerciseId, db)
  })
}

/** Progressionsvorschlag verwerfen: gleiches Gewicht, Wdh. über das Maximum hinaus. */
export async function dismissSuggestion(workoutExerciseId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  const we = await db.workoutExercises.get(workoutExerciseId)
  if (!we) return
  const workout = await db.workouts.get(we.workoutId)
  const ctx = await loadContext(await db.exercises.get(we.exerciseId), workout?.startedAt ?? Date.now(), db)
  const working = (await getExerciseSets(we.id, db)).filter((x) => x.setType === 'working')
  const range = { repMin: we.repMin ?? 6, repMax: we.repMax ?? 12 }
  const { sessions } = await progressionBasis({ id: we.planExerciseId, exerciseId: we.exerciseId, machineId: we.machineId, ...range }, ctx.kind, db, { before: workout?.startedAt, limit: 1 })
  const setPlans = working.map((x) => ({ ...range, ...(x.fixedWeight ? { weight: x.targetWeight } : {}) }))
  const s = dismissedSuggestion(sessions[0]?.sets ?? [], { ...paramsFromSnapshot(we, working.length), ...kindParams(ctx), setPlans })
  await applyTargets(we.id, s.weight, s.targetReps, db)
  await db.workoutExercises.update(we.id, { suggestionAccepted: false })
}

export async function acceptSuggestion(workoutExerciseId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  const we = await db.workoutExercises.get(workoutExerciseId)
  if (!we) return
  await applyTargets(we.id, we.suggestionWeight, we.suggestionReps ?? [], db)
  await db.workoutExercises.update(we.id, { suggestionAccepted: true })
}

async function applyTargets(weId: string, weight: number | undefined, reps: number[], db: SzaneGymDB) {
  const sets = await getExerciseSets(weId, db)
  const working = sets.filter((s) => s.setType === 'working' && !s.completedAt)
  const all = sets.filter((s) => s.setType === 'working')
  // Fest vorgegebene Satzgewichte (und ihre Ziele) bleiben, wie sie im Plan stehen
  await refreshWarmups(weId, db, all[0]?.fixedWeight ? all[0].targetWeight : weight)
  await Promise.all(
    working.filter((s) => !s.fixedWeight).map((s) => {
      const idx = all.findIndex((x) => x.id === s.id)
      return db.workoutSets.update(s.id, {
        targetWeight: weight,
        targetReps: reps[idx] ?? reps[reps.length - 1] ?? s.targetReps,
      })
    }),
  )
}

function paramsFromSnapshot(we: WorkoutExercise, sets: number): ProgressionParams {
  return {
    sets,
    repMin: we.repMin ?? 6,
    repMax: we.repMax ?? 12,
    targetRir: we.targetRir ?? 1,
    weightStep: we.weightStep ?? 2.5,
  }
}

/** Bewertung (1–5 Sterne) mit optionaler Begründung und eine Notiz zum Training */
export interface WorkoutFeedback {
  rating?: number
  ratingNote?: string
  notes?: string
}

/** Nur gültige Werte speichern: Sterne 1–5, leere Texte als leer */
function cleanFeedback(f: WorkoutFeedback): Partial<Workout> {
  const out: Partial<Workout> = {}
  if ('rating' in f) out.rating = f.rating != null && f.rating >= 1 && f.rating <= 5 ? Math.round(f.rating) : undefined
  if ('ratingNote' in f) out.ratingNote = f.ratingNote?.trim() || undefined
  if ('notes' in f) out.notes = f.notes?.trim() ?? ''
  return out
}

export async function setWorkoutFeedback(workoutId: string, feedback: WorkoutFeedback, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.workouts.update(workoutId, cleanFeedback(feedback))
}

export async function setExerciseNote(workoutExerciseId: string, note: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.workoutExercises.update(workoutExerciseId, { note: note.trim() || undefined })
}

/** Letzte Notiz zu einer Übung aus einem früheren Training (neueste zuerst) */
export async function lastExerciseNote(exerciseId: string, before: number, db: SzaneGymDB = defaultDb): Promise<{ note: string; at: number } | undefined> {
  const wes = (await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray()).filter((we) => we.note)
  if (wes.length === 0) return undefined
  const workouts = await db.workouts.bulkGet(wes.map((we) => we.workoutId))
  let best: { note: string; at: number } | undefined
  wes.forEach((we, i) => {
    const w = workouts[i]
    if (!w?.endedAt || w.startedAt >= before) return
    if (!best || w.startedAt > best.at) best = { note: we.note!, at: w.startedAt }
  })
  return best
}

/** Vergessenen Satz zu einer Übung eines abgeschlossenen Trainings nachtragen. */
export async function addFinishedSet(workoutExerciseId: string, input: SetInput, db: SzaneGymDB = defaultDb): Promise<void> {
  const we = await db.workoutExercises.get(workoutExerciseId)
  if (!we) return
  const sets = await getExerciseSets(workoutExerciseId, db)
  const workout = await db.workouts.get(we.workoutId)
  const lastDone = [...sets].reverse().find((s) => s.completedAt)
  await db.workoutSets.add({
    id: newId(),
    workoutExerciseId,
    orderIndex: (sets[sets.length - 1]?.orderIndex ?? -1) + 1,
    setType: 'working',
    actualWeight: input.weight,
    actualReps: input.reps,
    rir: input.rir,
    completedAt: (lastDone?.completedAt ?? workout?.endedAt ?? Date.now()) + 1,
  })
  await rebuildRecords(we.exerciseId, db)
  await syncPlanStartWeights([we.exerciseId], db)
}

export interface FinishResult {
  workoutId: string
  newRecords: number
  /** Gesetzt, wenn das Beenden vergessen wurde: Ende = letzter Satz statt jetzt */
  correctedEnd?: number
}

/** So lange nach dem letzten Satz gilt ein Training als „vergessen zu beenden“ */
const FORGOTTEN_AFTER_MS = 60 * 60_000

/**
 * Training beenden: offene Sätze und Übungen ohne erledigten Satz werden verworfen,
 * neue Rekorde gespeichert. Liegt der letzte Satz über eine Stunde zurück, wurde das Beenden vergessen –
 * dann endet das Training beim letzten Satz. Ohne einen einzigen erledigten Satz wird das Training gelöscht (→ null).
 */
export async function finishWorkout(workoutId: string, db: SzaneGymDB = defaultDb, feedback: WorkoutFeedback = {}): Promise<FinishResult | null> {
  const exerciseIds = [...new Set((await db.workoutExercises.where('workoutId').equals(workoutId).toArray()).map((we) => we.exerciseId))]
  const result = await finishWorkoutTx(workoutId, db, feedback)
  // Gewicht fürs nächste Mal in die Planübungen schreiben (Plan zeigt immer das aktuelle Gewicht)
  if (result) await syncPlanStartWeights(exerciseIds, db)
  return result
}

async function finishWorkoutTx(workoutId: string, db: SzaneGymDB, feedback: WorkoutFeedback): Promise<FinishResult | null> {
  return db.transaction('rw', [db.workouts, db.workoutExercises, db.workoutSets, db.personalRecords, db.exercises, db.bodyEntries], async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout) return null
    // Schon beendet (z. B. doppelt auf „Beenden“ getippt): nichts mehr verändern
    if (workout.endedAt) return { workoutId, newRecords: 0 }
    const wes = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
    let completed = 0
    let planned = 0
    let newRecords = 0
    let lastSetAt = 0
    for (const we of wes) {
      const sets = await db.workoutSets.where('workoutExerciseId').equals(we.id).toArray()
      const open = sets.filter((s) => !s.completedAt)
      planned += sets.length
      await db.workoutSets.bulkDelete(open.map((s) => s.id))
      const done = sets.filter((s) => s.completedAt)
      if (done.length === 0) {
        await db.workoutExercises.delete(we.id)
        continue
      }
      completed += done.length
      lastSetAt = Math.max(lastSetAt, ...done.map((s) => s.completedAt!))
      if (await updateRecords(we.exerciseId, done, workout?.startedAt ?? Date.now(), db)) newRecords++
    }
    if (completed === 0) {
      await db.workoutExercises.where('workoutId').equals(workoutId).delete()
      await db.workouts.delete(workoutId)
      return null
    }
    const now = Date.now()
    const forgotten = now - lastSetAt > FORGOTTEN_AFTER_MS
    const endedAt = forgotten ? Math.max(workout.startedAt, lastSetAt) : now
    await db.workouts.update(workoutId, { endedAt, plannedSets: planned, ...cleanFeedback(feedback) })
    return { workoutId, newRecords, ...(forgotten ? { correctedEnd: endedAt } : {}) }
  })
}

/** Rekordwerte eines Satzes: geschätztes 1RM und bewegte Last (bei Körpergewicht inkl. Körpergewicht) */
function recordCandidates(ctx: LoadContext): ['e1rm' | 'max_weight', (s: WorkoutSet) => number][] {
  const load = (s: WorkoutSet) => effectiveLoad(ctx.kind, s.actualWeight, ctx.bodyweight)
  return [
    ['e1rm', (s) => e1rm(load(s), s.actualReps!)],
    ['max_weight', load],
  ]
}

/** Sätze, die für Rekorde zählen: erledigte Arbeitssätze mit Wdh. und bewegter Last (Halteübungen haben keine Rekorde) */
function recordSets(sets: WorkoutSet[], ctx: LoadContext): WorkoutSet[] {
  if (ctx.kind === 'time') return []
  return sets.filter((s) => s.completedAt && s.setType === 'working' && s.actualReps && effectiveLoad(ctx.kind, s.actualWeight, ctx.bodyweight) > 0)
}

/** Speichert neue Rekorde (geschätztes 1RM, Maximalgewicht). true = mindestens ein neuer Rekord. */
async function updateRecords(exerciseId: string, sets: WorkoutSet[], at: number, db: SzaneGymDB): Promise<boolean> {
  const ctx = await loadContext(await db.exercises.get(exerciseId), at, db)
  const working = recordSets(sets, ctx)
  if (working.length === 0) return false
  const existing = await db.personalRecords.where('exerciseId').equals(exerciseId).toArray()
  const best = (type: 'e1rm' | 'max_weight') => Math.max(0, ...existing.filter((r) => r.type === type).map((r) => r.value))
  let improved = false
  for (const [type, value] of recordCandidates(ctx)) {
    const top = working.reduce((a, b) => (value(b) > value(a) ? b : a))
    const v = Math.round(value(top) * 100) / 100
    // Erstes Training einer Übung zählt nicht als Rekord, wird aber als Basis gespeichert
    if (v > best(type)) {
      if (existing.length > 0) improved = true
      await db.personalRecords.add({ id: newId(), exerciseId, type, value: v, workoutSetId: top.id, achievedAt: top.completedAt ?? Date.now() })
    }
  }
  return improved
}

/** Rekorde einer Übung aus allen abgeschlossenen Trainings neu aufbauen (nach Bearbeiten/Löschen). */
export async function rebuildRecords(exerciseId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  const wes = await db.workoutExercises.where('exerciseId').equals(exerciseId).toArray()
  const workouts = await db.workouts.bulkGet([...new Set(wes.map((we) => we.workoutId))])
  const ended = new Map(workouts.filter((w): w is Workout => !!w?.endedAt).map((w) => [w.id, w]))
  const ordered = wes.filter((we) => ended.has(we.workoutId)).sort((x, y) => ended.get(x.workoutId)!.startedAt - ended.get(y.workoutId)!.startedAt)

  const exercise = await db.exercises.get(exerciseId)
  const best = { e1rm: 0, max_weight: 0 }
  const records: PersonalRecord[] = []
  for (const we of ordered) {
    const ctx = await loadContext(exercise, ended.get(we.workoutId)!.startedAt, db)
    const sets = recordSets(await db.workoutSets.where('workoutExerciseId').equals(we.id).toArray(), ctx)
    if (sets.length === 0) continue
    for (const [type, value] of recordCandidates(ctx)) {
      const top = sets.reduce((p, q) => (value(q) > value(p) ? q : p))
      const v = Math.round(value(top) * 100) / 100
      if (v > best[type]) {
        best[type] = v
        records.push({ id: newId(), exerciseId, type, value: v, workoutSetId: top.id, achievedAt: top.completedAt ?? Date.now() })
      }
    }
  }
  await db.transaction('rw', db.personalRecords, async () => {
    await db.personalRecords.where('exerciseId').equals(exerciseId).delete()
    await db.personalRecords.bulkAdd(records)
  })
}

/** Satz eines abgeschlossenen Trainings korrigieren. */
export async function updateFinishedSet(setId: string, input: SetInput, db: SzaneGymDB = defaultDb): Promise<void> {
  const set = await db.workoutSets.get(setId)
  if (!set) return
  await db.workoutSets.update(setId, { actualWeight: input.weight, actualReps: input.reps, rir: input.rir })
  const we = await db.workoutExercises.get(set.workoutExerciseId)
  if (we) {
    await rebuildRecords(we.exerciseId, db)
    await syncPlanStartWeights([we.exerciseId], db)
  }
}

/** Alles, was beim Löschen eines Satzes verschwunden ist – zum Wiederherstellen */
export interface DeletedSet {
  set: WorkoutSet
  exerciseId: string
  /** War es der letzte Satz der Übung bzw. des Trainings, sind auch diese weg */
  we?: WorkoutExercise
  workout?: Workout
}

/** Satz aus einem abgeschlossenen Training löschen. Bleibt nichts übrig, verschwindet auch die Übung bzw. das Training. */
export async function deleteFinishedSet(setId: string, db: SzaneGymDB = defaultDb): Promise<DeletedSet | undefined> {
  const deleted = await db.transaction('rw', [db.workouts, db.workoutExercises, db.workoutSets], async (): Promise<DeletedSet | undefined> => {
    const set = await db.workoutSets.get(setId)
    const we = set && (await db.workoutExercises.get(set.workoutExerciseId))
    if (!set || !we) return undefined
    const gone: DeletedSet = { set, exerciseId: we.exerciseId }
    await db.workoutSets.delete(setId)
    if ((await db.workoutSets.where('workoutExerciseId').equals(we.id).count()) === 0) {
      gone.we = we
      await db.workoutExercises.delete(we.id)
      if ((await db.workoutExercises.where('workoutId').equals(we.workoutId).count()) === 0) {
        gone.workout = await db.workouts.get(we.workoutId)
        await db.workouts.delete(we.workoutId)
      }
    }
    return gone
  })
  if (deleted) {
    await rebuildRecords(deleted.exerciseId, db)
    await syncPlanStartWeights([deleted.exerciseId], db)
  }
  return deleted
}

/** „Rückgängig“ nach deleteFinishedSet */
export async function restoreFinishedSet(d: DeletedSet, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', [db.workouts, db.workoutExercises, db.workoutSets], async () => {
    if (d.workout) await db.workouts.put(d.workout)
    if (d.we) await db.workoutExercises.put(d.we)
    // Übung inzwischen anderweitig gelöscht: keinen verwaisten Satz anlegen
    if (!(await db.workoutExercises.get(d.set.workoutExerciseId))) throw new Error('Die Übung gibt es nicht mehr.')
    await db.workoutSets.put(d.set)
  })
  await rebuildRecords(d.exerciseId, db)
  await syncPlanStartWeights([d.exerciseId], db)
}

/** Längste Dauer, die sich für ein Training eintragen lässt */
export const MAX_WORKOUT_MIN = 600

/**
 * Beginn und Dauer eines abgeschlossenen Trainings korrigieren. Die Sätze wandern mit; weil die Reihenfolge der
 * Trainings Rekorde und Vorschläge bestimmt, werden beide neu berechnet. Wirft bei unmöglichen Zeiten.
 */
export async function updateWorkoutTime(workoutId: string, startedAt: number, endedAt: number, db: SzaneGymDB = defaultDb, now = Date.now()): Promise<void> {
  if (!Number.isFinite(startedAt) || !Number.isFinite(endedAt) || endedAt <= startedAt) throw new Error('Die Dauer muss größer als 0 sein.')
  if (endedAt - startedAt > MAX_WORKOUT_MIN * 60_000) throw new Error('Länger als 10 Stunden geht nicht.')
  if (endedAt > now) throw new Error('Das Training läge in der Zukunft.')
  const exerciseIds = await db.transaction('rw', [db.workouts, db.workoutExercises, db.workoutSets], async () => {
    const workout = await db.workouts.get(workoutId)
    if (!workout?.endedAt) throw new Error('Nur abgeschlossene Trainings lassen sich ändern.')
    const shift = startedAt - workout.startedAt
    await db.workouts.update(workoutId, { startedAt, endedAt })
    if (shift === 0) return []
    const wes = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
    await db.workoutSets.where('workoutExerciseId').anyOf(wes.map((we) => we.id)).modify((s) => {
      if (s.completedAt) s.completedAt += shift
    })
    return [...new Set(wes.map((we) => we.exerciseId))]
  })
  for (const id of exerciseIds) await rebuildRecords(id, db)
  if (exerciseIds.length) await syncPlanStartWeights(exerciseIds, db)
}

export interface NextSuggestion {
  workoutExerciseId: string
  exerciseId: string
  name: string
  kind: LoadKind
  suggestion: Suggestion
}

/**
 * „Fürs nächste Mal“ für jede Übung eines abgeschlossenen Trainings – aber nur, wenn dieses Training
 * das jüngste dieser Übung ist (sonst wäre der Vorschlag veraltet).
 */
export async function nextSuggestions(workoutId: string, db: SzaneGymDB = defaultDb): Promise<NextSuggestion[]> {
  if ((await getSettings(db)).showSuggestions === false) return []
  const wes = await db.workoutExercises.where('workoutId').equals(workoutId).sortBy('orderIndex')
  const exs = await db.exercises.bulkGet(wes.map((we) => we.exerciseId))
  const result: NextSuggestion[] = []
  for (const [i, we] of wes.entries()) {
    const [latest] = await exerciseHistory(we.exerciseId, db, { limit: 1 })
    if (latest?.workout.id !== workoutId) continue
    const pe = we.planExerciseId ? await db.planExercises.get(we.planExerciseId) : undefined
    if (allWeightsFixed(pe?.setPlans)) continue
    // Gleiche Rechnung wie beim nächsten Trainingsstart; ohne Planübung gelten die Vorgaben dieses Trainings
    const snapshot = { ...paramsFromSnapshot(we, latest.sets.length), exerciseId: we.exerciseId, machineId: we.machineId }
    const { ctx, suggestion } = await nextSuggestionFor(exs[i], pe?.exerciseId === we.exerciseId ? pe : snapshot, Date.now(), db, undefined, we.weightSteps)
    result.push({ workoutExerciseId: we.id, exerciseId: we.exerciseId, name: exs[i]?.name ?? '?', kind: ctx.kind, suggestion })
  }
  return result
}

/** Training komplett verwerfen bzw. löschen. */
export async function discardWorkout(workoutId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  const affected = new Set<string>()
  await db.transaction('rw', [db.workouts, db.workoutExercises, db.workoutSets, db.personalRecords], async () => {
    const wes = await db.workoutExercises.where('workoutId').equals(workoutId).toArray()
    wes.forEach((we) => affected.add(we.exerciseId))
    const weIds = wes.map((we) => we.id)
    const setIds = (await db.workoutSets.where('workoutExerciseId').anyOf(weIds).primaryKeys()) as string[]
    await db.personalRecords.filter((r) => setIds.includes(r.workoutSetId)).delete()
    await db.workoutSets.bulkDelete(setIds)
    await db.workoutExercises.bulkDelete(weIds)
    await db.workouts.delete(workoutId)
  })
  // Gelöschte Bestwerte können frühere Trainings wieder zum Rekordhalter machen
  for (const id of affected) await rebuildRecords(id, db)
  await syncPlanStartWeights([...affected], db)
}

/**
 * Schreibt in alle Planübungen der genannten Übungen (ohne Angabe: alle) das Gewicht fürs nächste Training –
 * so steht im Plan immer das aktuelle Gewicht (50 → … → 80 kg). Von Hand eingestellte Gewichte,
 * die noch auf ihr Training warten, bleiben unangetastet. Gibt die Zahl geänderter Planübungen zurück.
 */
export async function syncPlanStartWeights(exerciseIds?: string[], db: SzaneGymDB = defaultDb): Promise<number> {
  if (!exerciseIds) await alignSharedValues(db)
  const pes = exerciseIds ? await db.planExercises.where('exerciseId').anyOf(exerciseIds).toArray() : await db.planExercises.toArray()
  let changed = 0
  for (const pe of pes) {
    const exercise = await db.exercises.get(pe.exerciseId)
    if (!exercise || loadKind(exercise) === 'time') continue
    const { last, known, ctx, suggestion } = await nextSuggestionFor(exercise, pe, Date.now(), db)
    if (!known) continue
    if (pe.startWeight != null && pe.startWeightSetAt && (!last || pe.startWeightSetAt > last.workout.startedAt)) continue
    // Neues Gerät, dort noch nie trainiert: das Gewicht vom alten Gerät gilt hier nicht
    if (!last && suggestion.weight == null) {
      if (pe.startWeight == null) continue
      await db.planExercises.update(pe.id, { startWeight: undefined, startWeightSetAt: undefined })
      changed++
      continue
    }
    const weight = suggestion.weight ?? (ctx.kind === 'bodyweight' ? 0 : undefined)
    if (weight == null) continue
    if (pe.startWeight != null && Math.abs(pe.startWeight - weight) < 1e-9 && !pe.startWeightSetAt) continue
    await db.planExercises.update(pe.id, { startWeight: weight, startWeightSetAt: undefined })
    changed++
  }
  return changed
}

/** Gerät einer Übung wechseln und gleich das dort gültige Gewicht in den Plan schreiben */
export async function assignMachineAndSync(planExerciseId: string, machineId: string | undefined, db: SzaneGymDB = defaultDb): Promise<void> {
  await assignMachine(planExerciseId, machineId, db)
  const pe = await db.planExercises.get(planExerciseId)
  if (pe) await syncPlanStartWeights([pe.exerciseId], db)
}

/** Neue Reihenfolge der Übungen im laufenden Training (orderedIds = WorkoutExercise-IDs) */
export async function reorderWorkoutExercises(orderedIds: string[], db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.workoutExercises, async () => {
    await Promise.all(orderedIds.map((id, i) => db.workoutExercises.update(id, { orderIndex: i })))
  })
}

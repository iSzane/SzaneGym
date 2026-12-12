// Doppelte Progression – KONZEPT.md Kap. 4. Reine Funktionen, keine Datenbank.
import type { ProgressionTrigger, SuggestionReason, SuggestionType } from '@/db/types'
import { nearestStep, stepDown, stepUp } from './machines'

export interface PerformedSet {
  weight: number
  reps: number
  rir?: number
}

export interface ProgressionParams {
  sets: number
  repMin: number
  repMax: number
  targetRir: number
  weightStep: number
  trigger: ProgressionTrigger
  /** Startgewicht aus dem Plan, falls es noch keine Historie gibt */
  startWeight?: number
  /** Schrittweite beim Steigern der Wdh. (Halteübungen: Sekunden, z. B. 5) */
  repStep?: number
  /**
   * Körpergewichtsübungen: Körpergewicht in kg, das zum Gewichtsfeld (Zusatz/Unterstützung) addiert wird,
   * um die Wdh. nach einer Steigerung zu schätzen. undefined = normale Gewichtsübung.
   */
  loadOffset?: number
  /** Gerät mit festen Gewichtsstufen (aufsteigend): Steigern/Senken springt auf die nächste echte Stufe */
  weightSteps?: number[]
}

export interface Suggestion {
  type: SuggestionType | 'first'
  /** Vorgeschlagenes Gewicht (undefined = Körpergewicht / unbekannt) */
  weight?: number
  /** Gewicht des letzten Trainings (für „statt …“) */
  previousWeight?: number
  /** Ziel-Wdh. je Arbeitssatz (Länge = params.sets) */
  targetReps: number[]
  /** Begründung – fehlt bei „first“ und nach verworfenem Vorschlag */
  reason?: SuggestionReason
}

/** Geschätztes 1RM nach Epley */
export function e1rm(weight: number, reps: number): number {
  if (reps <= 0) return 0
  if (reps === 1) return weight
  return weight * (1 + reps / 30)
}

/**
 * Steigerungsregel (für alle Übungen gleich): Jeder geplante Arbeitssatz hat das Wdh.-Maximum erreicht.
 * Fehlende Sätze zählen als nicht geschafft – so wird ein Gewicht erst „eingearbeitet“, bevor es weitergeht.
 * Die frühere Einstellung „Mehrheit/Erster Satz“ (`trigger`) wird nicht mehr ausgewertet.
 */
export function triggerMet(reps: number[], p: Pick<ProgressionParams, 'repMax'> & { sets?: number }): boolean {
  if (reps.length === 0 || reps.length < (p.sets ?? 0)) return false
  return reps.every((r) => r >= p.repMax)
}

const round = (n: number) => Math.round(n * 100) / 100
const fill = (n: number, v: number) => Array.from({ length: n }, () => v)
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/**
 * Vorschlag fürs nächste Training.
 * @param last Arbeitssätze des letzten Trainings dieser Übung (leer = noch nie trainiert)
 * @param beforeLast Arbeitssätze des vorletzten Trainings (für „Gewicht ↓“)
 */
export function suggestNext(last: PerformedSet[], beforeLast: PerformedSet[], p: ProgressionParams): Suggestion {
  const stack = p.weightSteps && p.weightSteps.length > 1 ? p.weightSteps : undefined
  if (last.length === 0) {
    // Startgewicht auf eine echte Gerätestufe setzen
    const start = p.startWeight != null && p.startWeight !== 0 && stack ? nearestStep(stack, p.startWeight) : p.startWeight
    return { type: 'first', weight: start, targetReps: fill(p.sets, p.repMin) }
  }

  // Maßgebliches Gewicht = häufigstes Gewicht der Arbeitssätze (bei Gleichstand das höhere)
  const weight = modeWeight(last)
  const atWeight = last.filter((s) => s.weight === weight)
  const reps = atWeight.map((s) => s.reps)
  const lastReps = (i: number) => last[i]?.reps ?? last[last.length - 1]?.reps ?? p.repMin
  // Ein Satz mit weniger Gewicht (z. B. abgespeckt, weil es nicht mehr ging) zählt als nicht geschafft
  const dropped = last.some((s) => s.weight < weight)
  // Steigern geht auch bei Unterstützung (−20 → −17,5) – nur ohne jedes Gewicht (reines Körpergewicht) nicht
  // Mit Gerät: nur steigern, wenn es eine höhere Stufe gibt
  // Gewichtsübung (kein Körpergewicht, keine Halteübung): auch von 0 kg aus steigerbar (z. B. leere Stange nicht mitgezählt)
  const weightKind = p.loadOffset == null && p.repStep == null
  const canAddWeight = p.weightStep > 0 && (weight !== 0 || (weightKind && !stack)) && (!stack || stepUp(stack, weight) != null)
  const repStep = p.repStep ?? 1
  const load = (w: number) => w + (p.loadOffset ?? 0)
  // Gewicht halten: am Gerät auf eine echte Stufe (z. B. Gerät erst nachträglich zugeordnet, 20 kg gibt es dort nicht)
  const keep = stack && weight !== 0 ? nearestStep(stack, weight) : weight
  const reason: SuggestionReason = {
    weight,
    reps,
    repMin: p.repMin,
    repMax: p.repMax,
    trigger: p.trigger,
    step: p.weightStep,
    atMax: reps.filter((r) => r >= p.repMax).length,
    noWeightStep: !canAddWeight,
    ...(stack ? { machine: true } : {}),
  }

  if (!dropped && triggerMet(reps, p) && canAddWeight) {
    // RIR-Filter: alle Sätze mit RIR eingetragen und mindestens 3 über dem Ziel-RIR (Standard-Ziel 1 → RIR ≥ 4) → doppelter Schritt
    const rirs = atWeight.map((s) => s.rir)
    const veryEasy = rirs.length > 0 && rirs.every((r) => r != null && r >= (p.targetRir ?? 1) + 3)
    const next = stack ? stepUp(stack, weight, veryEasy ? 2 : 1)! : round(weight + p.weightStep * (veryEasy ? 2 : 1))
    const targetReps = Array.from({ length: p.sets }, (_, i) => {
      const s = last[i] ?? last[last.length - 1]!
      if (load(s.weight) <= 0 || load(next) <= 0) return p.repMin
      const est = Math.floor(30 * (e1rm(load(s.weight), s.reps) / load(next) - 1))
      return clamp(est, p.repMin, p.repMax)
    })
    return { type: 'weight_up', weight: next, previousWeight: weight, targetReps, reason: { ...reason, veryEasy } }
  }

  if (reps.every((r) => r >= p.repMin)) {
    // Körpergewicht oder kein Schritt: über das Maximum hinaus steigern
    const cap = canAddWeight ? p.repMax : Infinity
    // Mit Reserve (RIR 1–3) im letzten Training: so viele Wdh. mehr wie RIR, sonst +1 (bei Zeitübungen je ein Schritt)
    const bonus = (i: number) => Math.max(1, Math.min(3, last[i]?.rir ?? last[last.length - 1]?.rir ?? 0))
    const targetReps = Array.from({ length: p.sets }, (_, i) => Math.min(lastReps(i) + repStep * bonus(i), cap))
    return { type: 'reps_up', weight: keep || undefined, previousWeight: weight || undefined, targetReps, reason }
  }

  const prevBelow =
    beforeLast.some((s) => s.weight === weight && s.reps < p.repMin)
  // Leichter geht auch auf der höchsten Gerätestufe – entscheidend ist nur, ob es eine tiefere Stufe gibt
  // Gewichtsübungen gehen nie auf 0 kg – sonst gäbe es danach kein Gewicht mehr zum Steigern
  const canLower = weight !== 0 && (stack ? stepDown(stack, weight) != null : p.weightStep > 0 && (!weightKind || weight - p.weightStep > 1e-9))
  if (prevBelow && canLower) {
    const next = lighter(weight, p.weightStep, stack, weightKind)
    return { type: 'weight_down', weight: next, previousWeight: weight, targetReps: fill(p.sets, p.repMin), reason }
  }

  return {
    type: 'hold',
    weight: keep || undefined,
    previousWeight: weight || undefined,
    targetReps: Array.from({ length: p.sets }, (_, i) => Math.max(p.repMin, lastReps(i))),
    reason,
  }
}

/**
 * Leichteres Gewicht nach zwei Trainings unter dem Minimum: rund 5 % weniger, mindestens ein Schritt,
 * immer auf einem Gewicht, das sich auch einstellen lässt (Gerätestufe bzw. ganze Schritte vom bisherigen Gewicht).
 */
function lighter(weight: number, step: number, stack: number[] | undefined, weightKind = false): number {
  // Bei Unterstützung (negativ) heißt „leichter“: mehr Unterstützung
  if (weight < 0) return (stack && stepDown(stack, weight)) ?? round(weight - step)
  if (stack) {
    const below = stack.filter((w) => w <= weight * 0.95 + 1e-9 && w < weight - 1e-9)
    return below.length ? below[below.length - 1]! : stepDown(stack, weight)!
  }
  const steps = Math.max(1, Math.ceil((weight * 0.05) / step - 1e-9))
  return round(Math.max(weightKind ? step : 0, weight - steps * step))
}

/** Vorschlag verworfen (z. B. nächstes Gewicht existiert nicht): Wdh. über das Maximum hinaus steigern. */
export function dismissedSuggestion(last: PerformedSet[], p: ProgressionParams): Suggestion {
  const weight = last.length ? modeWeight(last) : p.startWeight
  const targetReps = Array.from({ length: p.sets }, (_, i) => (last[i]?.reps ?? last[last.length - 1]?.reps ?? p.repMin - (p.repStep ?? 1)) + (p.repStep ?? 1))
  return { type: 'hold', weight: weight || undefined, previousWeight: weight || undefined, targetReps }
}

function modeWeight(sets: PerformedSet[]): number {
  const counts = new Map<number, number>()
  for (const s of sets) counts.set(s.weight, (counts.get(s.weight) ?? 0) + 1)
  let best = 0
  let bestCount = -1
  for (const [w, c] of counts) {
    if (c > bestCount || (c === bestCount && w > best)) {
      best = w
      bestCount = c
    }
  }
  return best
}

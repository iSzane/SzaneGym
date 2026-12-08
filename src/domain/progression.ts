// Doppelte Progression – KONZEPT.md Kap. 4. Reine Funktionen, keine Datenbank.
import type { ProgressionTrigger, SuggestionReason, SuggestionType } from '@/db/types'
import { stepDown, stepUp } from './machines'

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

/** Wie viele Arbeitssätze müssen das Maximum erreichen? */
export function requiredAtMax(sets: number, trigger: ProgressionTrigger): number {
  if (trigger === 'all_sets') return sets
  if (trigger === 'first_set') return 1
  return Math.ceil(sets / 2)
}

export function triggerMet(reps: number[], p: Pick<ProgressionParams, 'repMin' | 'repMax' | 'trigger'>): boolean {
  if (reps.length === 0) return false
  if (p.trigger === 'first_set') return (reps[0] ?? 0) >= p.repMax
  if (p.trigger === 'all_sets') return reps.every((r) => r >= p.repMax)
  const atMax = reps.filter((r) => r >= p.repMax).length
  return atMax >= requiredAtMax(reps.length, 'majority') && reps.every((r) => r >= p.repMin)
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
  if (last.length === 0) {
    return { type: 'first', weight: p.startWeight, targetReps: fill(p.sets, p.repMin) }
  }

  // Maßgebliches Gewicht = häufigstes Gewicht der Arbeitssätze (bei Gleichstand das höhere)
  const weight = modeWeight(last)
  const atWeight = last.filter((s) => s.weight === weight)
  const reps = atWeight.map((s) => s.reps)
  const lastReps = (i: number) => last[i]?.reps ?? last[last.length - 1]?.reps ?? p.repMin
  // Steigern geht auch bei Unterstützung (−20 → −17,5) – nur ohne jedes Gewicht (reines Körpergewicht) nicht
  const stack = p.weightSteps && p.weightSteps.length > 1 ? p.weightSteps : undefined
  // Mit Gerät: nur steigern, wenn es eine höhere Stufe gibt
  const canAddWeight = p.weightStep > 0 && weight !== 0 && (!stack || stepUp(stack, weight) != null)
  const repStep = p.repStep ?? 1
  const load = (w: number) => w + (p.loadOffset ?? 0)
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

  if (triggerMet(reps, p) && canAddWeight) {
    // RIR-Filter: sehr leichte Sätze (RIR ≥ 4) → doppelter Schritt
    const rirs = atWeight.map((s) => s.rir).filter((r): r is number => r != null)
    const veryEasy = rirs.length > 0 && Math.min(...rirs) >= 4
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
    return { type: 'reps_up', weight: weight || undefined, previousWeight: weight || undefined, targetReps, reason }
  }

  const prevBelow =
    beforeLast.length > 0 && beforeLast.some((s) => s.weight === weight && s.reps < p.repMin)
  if (prevBelow && canAddWeight) {
    // Bei Unterstützung (negativ) heißt „leichter“: mehr Unterstützung
    const next =
      stack && stepDown(stack, weight) != null
        ? stepDown(stack, weight)!
        : weight > 0
          ? round(Math.max(0, weight - Math.max(p.weightStep, weight * 0.05)))
          : round(weight - p.weightStep)
    return { type: 'weight_down', weight: next, previousWeight: weight, targetReps: fill(p.sets, p.repMin), reason }
  }

  return {
    type: 'hold',
    weight: weight || undefined,
    previousWeight: weight || undefined,
    targetReps: Array.from({ length: p.sets }, (_, i) => Math.max(p.repMin, lastReps(i))),
    reason,
  }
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

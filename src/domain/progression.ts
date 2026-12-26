// Doppelte Progression – KONZEPT.md Kap. 4. Reine Funktionen, keine Datenbank.
import type { SetPlan, SuggestionReason, SuggestionType } from '@/db/types'
import { nearestStep, stepDown, stepUp } from './machines'

export interface PerformedSet {
  weight: number
  reps: number
  rir?: number
  /** Eigengewicht des Geräts (Schlitten/Stange) bei diesem Satz – nur fürs Volumen */
  baseWeight?: number
}

export interface ProgressionParams {
  sets: number
  repMin: number
  repMax: number
  targetRir: number
  weightStep: number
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
  /**
   * Vorgaben je Satz: eigener Wdh.-Bereich; Sätze mit fest vorgegebenem Gewicht zählen für die Steigerung nicht mit
   * (z. B. ein bewusst leichterer letzter Satz)
   */
  setPlans?: SetPlan[]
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
 * Hat jeder geplante Satz das Wdh.-Maximum erreicht? Fehlende Sätze zählen als nicht geschafft.
 */
export function triggerMet(reps: number[], p: Pick<ProgressionParams, 'repMax'> & { sets?: number }): boolean {
  return reps.length >= Math.max(1, p.sets ?? 1) && reps.every((r) => r >= p.repMax)
}

/**
 * Ab diesem RIR in allen Sätzen war es „viel zu leicht“. Eintragen lässt sich höchstens „3+“ (gespeichert als 3) –
 * beim üblichen Ziel-RIR 0 oder 1 reicht das. Bei höherem Ziel-RIR müssen es 3 mehr als das Ziel sein.
 */
const veryEasyRir = (targetRir: number) => (targetRir <= 1 ? 3 : targetRir + 3)

const fixedCount = (p: Pick<ProgressionParams, 'setPlans'>) => (p.setPlans ?? []).filter((s) => s.weight != null).length

/** Wdh.-Bereich eines Satzes: eigene Vorgabe, sonst die der Übung */
const rangeOf = (p: ProgressionParams, i: number) => ({ repMin: p.setPlans?.[i]?.repMin ?? p.repMin, repMax: p.setPlans?.[i]?.repMax ?? p.repMax })

/** Sätze, die über Steigern/Halten/Senken entscheiden, jeweils mit ihrem Wdh.-Bereich */
function judgedSets(sets: PerformedSet[], p: ProgressionParams): (PerformedSet & { repMin: number; repMax: number })[] {
  const all = sets.map((s, i) => ({ ...s, ...rangeOf(p, i) }))
  const auto = all.filter((_, i) => p.setPlans?.[i]?.weight == null)
  return auto.length ? auto : all
}

const round = (n: number) => Math.round(n * 100) / 100
const fill = (n: number, v: number) => Array.from({ length: n }, () => v)
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/**
 * Vorschlag fürs nächste Training. Gesteigert wird, wenn jeder geplante Arbeitssatz sein Wdh.-Maximum erreicht hat;
 * fehlende Sätze zählen als nicht geschafft – so wird ein Gewicht erst „eingearbeitet“, bevor es weitergeht.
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

  // Sätze mit eigenem Wdh.-Bereich; fest vorgegebene Gewichte bleiben außen vor (sind alle fest, zählen alle)
  const judged = judgedSets(last, p)
  // Maßgebliches Gewicht = häufigstes Gewicht der Arbeitssätze (bei Gleichstand das höhere)
  const weight = modeWeight(judged)
  const atWeight = judged.filter((s) => s.weight === weight)
  const reps = atWeight.map((s) => s.reps)
  const lastReps = (i: number) => last[i]?.reps ?? last[last.length - 1]?.reps ?? p.repMin
  // Ein Satz mit weniger Gewicht (z. B. abgespeckt, weil es nicht mehr ging) zählt als nicht geschafft
  const dropped = judged.some((s) => s.weight < weight)
  // Ein Satz mit mehr Gewicht zählt mit, wenn auch er das Maximum erreicht hat
  const reached = judged.filter((s) => s.weight >= weight && s.reps >= s.repMax).length
  const planned = Math.max(1, p.sets - fixedCount(p))
  const allAtMax = !dropped && reached === judged.length && reached >= planned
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
    step: p.weightStep,
    atMax: atWeight.filter((s) => s.reps >= s.repMax).length,
    noWeightStep: !canAddWeight,
    ...(stack ? { machine: true } : {}),
  }

  if (allAtMax && canAddWeight) {
    // RIR-Turbo: in allen Sätzen sehr viel Reserve → doppelter Schritt
    const rirs = atWeight.map((s) => s.rir)
    const veryEasy = rirs.length > 0 && rirs.every((r) => r != null && r >= veryEasyRir(p.targetRir ?? 1))
    const next = stack ? stepUp(stack, weight, veryEasy ? 2 : 1)! : round(weight + p.weightStep * (veryEasy ? 2 : 1))
    const targetReps = Array.from({ length: p.sets }, (_, i) => {
      const s = last[i] ?? last[last.length - 1]!
      const { repMin, repMax } = rangeOf(p, i)
      if (load(s.weight) <= 0 || load(next) <= 0) return repMin
      const est = Math.floor(30 * (e1rm(load(s.weight), s.reps) / load(next) - 1))
      return clamp(est, repMin, repMax)
    })
    return { type: 'weight_up', weight: next, previousWeight: weight, targetReps, reason: { ...reason, veryEasy } }
  }

  if (atWeight.every((s) => s.reps >= s.repMin)) {
    // Körpergewicht oder kein Schritt: über das Maximum hinaus steigern
    const cap = (i: number) => (canAddWeight ? rangeOf(p, i).repMax : Infinity)
    // Mit Reserve (RIR 1–3) im letzten Training: so viele Wdh. mehr wie RIR, sonst +1 (bei Zeitübungen je ein Schritt)
    const bonus = (i: number) => Math.max(1, Math.min(3, last[i]?.rir ?? last[last.length - 1]?.rir ?? 0))
    const targetReps = Array.from({ length: p.sets }, (_, i) => Math.min(lastReps(i) + repStep * bonus(i), cap(i)))
    return { type: 'reps_up', weight: keep || undefined, previousWeight: weight || undefined, targetReps, reason }
  }

  const prevBelow = judgedSets(beforeLast, p).some((s) => s.weight === weight && s.reps < s.repMin)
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
    targetReps: Array.from({ length: p.sets }, (_, i) => Math.max(rangeOf(p, i).repMin, lastReps(i))),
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
  const weight = last.length ? modeWeight(judgedSets(last, p)) : p.startWeight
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

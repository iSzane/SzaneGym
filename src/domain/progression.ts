// Doppelte Progression – KONZEPT.md Kap. 4. Reine Funktionen, keine Datenbank.
import type { SetPlan, SuggestionReason, SuggestionType } from '@/db/types'
import { nearestStep, stepDown, stepUp } from './machines'

export interface PerformedSet {
  weight: number
  reps: number
  rir?: number
  /** Wdh.-Bereich, unter dem der Satz gemacht wurde – nur gesetzt, wenn er von einem anderen Trainingstag stammt */
  repMin?: number
  repMax?: number
  /** Gewicht war im Plan fest vorgegeben */
  fixed?: boolean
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
  /** Geplante Sätze des letzten Trainings, falls es an einem anderen Trainingstag war (sonst gilt `sets`) */
  lastPlannedSets?: number
}

/** Überschneiden sich zwei Wdh.-Bereiche? Wenn nicht (5–6 schwer, 12–15 leicht), sind es zwei getrennte Arbeitsgewichte. */
export function rangesOverlap(a: { repMin: number; repMax: number }, b: { repMin: number; repMax: number }): boolean {
  return a.repMin <= b.repMax && b.repMin <= a.repMax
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

interface JudgedSet extends PerformedSet {
  repMin: number
  repMax: number
  index: number
}

/**
 * Sätze, die über Steigern/Halten/Senken entscheiden. Jeder wird an dem Wdh.-Bereich gemessen, unter dem er gemacht wurde:
 * am selben Trainingstag gilt die heutige Vorgabe, von einem anderen Tag bringt der Satz seinen Bereich mit.
 */
function judgedSets(sets: PerformedSet[], p: ProgressionParams): JudgedSet[] {
  const all = sets.map((s, i) => {
    const other = s.repMin != null && s.repMax != null
    return { ...s, ...(other ? { repMin: s.repMin!, repMax: s.repMax! } : rangeOf(p, i)), fixed: other ? !!s.fixed : p.setPlans?.[i]?.weight != null, index: i }
  })
  const auto = all.filter((s) => !s.fixed)
  return auto.length ? auto : all
}

/**
 * Arbeitsgewicht des Trainings: das höchste Gewicht, mit dem mindestens ein Satz das Wdh.-Minimum erreicht hat
 * („geschafft ist geschafft“). Hat keiner das Minimum erreicht: das häufigste Gewicht.
 */
function baseWeight(judged: JudgedSet[]): number {
  const reached = judged.filter((s) => s.reps >= s.repMin).map((s) => s.weight)
  return reached.length ? Math.max(...reached) : modeWeight(judged)
}

/**
 * Satz, an dem sich das Wdh.-Ziel von Satz `i` orientiert. Es zählen nur Sätze mit dem Arbeitsgewicht:
 * Wdh., die mit einem anderen Gewicht gemacht wurden, sagen darüber nichts aus.
 */
function referenceSet(i: number, last: PerformedSet[], atWeight: JudgedSet[]): { reps: number; rir?: number; own: boolean } {
  const own = atWeight.find((s) => s.index === i)
  if (own) return { ...own, own: true }
  const near = [...atWeight].reverse().find((s) => s.index < i) ?? atWeight[0]!
  // Ein beim letzten Mal gar nicht gemachter Satz soll wie der letzte davor gesteigert werden
  return { ...near, own: i >= last.length }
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
  const weight = baseWeight(judged)
  const atWeight = judged.filter((s) => s.weight === weight)
  const reps = atWeight.map((s) => s.reps)
  const ref = (i: number) => referenceSet(i, last, atWeight)
  // Ein Satz mit weniger Gewicht (z. B. abgespeckt, weil es nicht mehr ging) zählt als nicht geschafft
  const dropped = judged.some((s) => s.weight < weight)
  // Ein Satz mit mehr Gewicht zählt mit, wenn auch er das Maximum erreicht hat
  const reached = judged.filter((s) => s.weight >= weight && s.reps >= s.repMax).length
  const planned = p.lastPlannedSets ?? Math.max(1, p.sets - fixedCount(p))
  const allAtMax = !dropped && reached === judged.length && reached >= planned
  // Steigern geht auch bei Unterstützung (−20 → −17,5) – nur ohne jedes Gewicht (reines Körpergewicht) nicht
  // Mit Gerät: nur steigern, wenn es eine höhere Stufe gibt
  // Gewichtsübung (kein Körpergewicht, keine Halteübung): auch von 0 kg aus steigerbar (z. B. leere Stange nicht mitgezählt)
  const weightKind = p.loadOffset == null && p.repStep == null
  const canAddWeight = p.weightStep > 0 && (weight !== 0 || (weightKind && !stack)) && (!stack || stepUp(stack, weight) != null)
  const repStep = p.repStep ?? 1
  const load = (w: number) => w + (p.loadOffset ?? 0)
  // Mehr als das Maximum schon geschafft: Das bleibt das Ziel dieses Satzes, sonst hörte man früher auf als letztes Mal
  const done = (i: number) => atWeight.find((s) => s.index === i)?.reps ?? 0
  // Ohne steigerbares Gewicht (reines Körpergewicht, höchste Stufe) geht es über das Maximum hinaus weiter
  const cap = (i: number) => (canAddWeight ? Math.max(rangeOf(p, i).repMax, done(i)) : Infinity)
  // Bereich, unter dem das Gewicht zuletzt bewegt wurde (kann von einem anderen Trainingstag stammen)
  const base = atWeight[0]!
  const today = rangeOf(p, base.index)
  const otherRange = base.repMin !== today.repMin || base.repMax !== today.repMax
  const reason: SuggestionReason = {
    weight,
    reps,
    repMin: otherRange ? base.repMin : p.repMin,
    repMax: otherRange ? base.repMax : p.repMax,
    step: p.weightStep,
    atMax: atWeight.filter((s) => s.reps >= s.repMax).length,
    noWeightStep: !canAddWeight,
    ...(stack ? { machine: true } : {}),
    ...(otherRange ? { otherRange: true } : {}),
  }

  if (allAtMax && canAddWeight) {
    // RIR-Turbo: in allen Sätzen sehr viel Reserve → doppelter Schritt
    const rirs = atWeight.map((s) => s.rir)
    const veryEasy = rirs.length > 0 && rirs.every((r) => r != null && r >= veryEasyRir(p.targetRir ?? 1))
    const next = stack ? stepUp(stack, weight, veryEasy ? 2 : 1)! : round(weight + p.weightStep * (veryEasy ? 2 : 1))
    // An einem Tag mit weniger Wdh. geschafft: steigern nur, wenn das neue Gewicht auch für das heutige Minimum reicht
    const enough = !otherRange || load(weight) <= 0 || 30 * (e1rm(load(weight), base.reps) / load(next) - 1) >= today.repMin
    const targetReps = Array.from({ length: p.sets }, (_, i) => {
      const s = last[i] ?? last[last.length - 1]!
      const { repMin, repMax } = rangeOf(p, i)
      if (load(s.weight) <= 0 || load(next) <= 0) return repMin
      const est = Math.floor(30 * (e1rm(load(s.weight), s.reps) / load(next) - 1))
      return clamp(est, repMin, repMax)
    })
    if (enough) return { type: 'weight_up', weight: next, previousWeight: weight, targetReps, reason: { ...reason, veryEasy } }
  }

  if (atWeight.every((s) => s.reps >= s.repMin)) {
    // Mit Reserve (RIR 1–3) im letzten Training: so viele Wdh. mehr wie RIR, sonst +1 (bei Zeitübungen je ein Schritt)
    const targetReps = Array.from({ length: p.sets }, (_, i) => {
      const r = ref(i)
      const bonus = r.own ? Math.max(1, Math.min(3, r.rir ?? 0)) : 0
      return Math.max(rangeOf(p, i).repMin, Math.min(r.reps + repStep * bonus, cap(i)))
    })
    return { type: 'reps_up', weight: weight || undefined, previousWeight: weight || undefined, targetReps, reason }
  }

  const prevBelow = judgedSets(beforeLast, p).some((s) => s.weight === weight && s.reps < s.repMin)
  // Leichter geht auch auf der höchsten Gerätestufe – entscheidend ist nur, ob es eine tiefere Stufe gibt
  // Gewichtsübungen gehen nie auf 0 kg – sonst gäbe es danach kein Gewicht mehr zum Steigern
  const canLower = weight !== 0 && (stack ? stepDown(stack, weight) != null : p.weightStep > 0 && (!weightKind || weight - p.weightStep > 1e-9))
  // Leichter wird es erst, wenn zuletzt kein einziger Satz das Minimum erreicht hat
  if (prevBelow && canLower && atWeight.every((s) => s.reps < s.repMin)) {
    const next = lighter(weight, p.weightStep, stack, weightKind)
    return { type: 'weight_down', weight: next, previousWeight: weight, targetReps: fill(p.sets, p.repMin), reason }
  }

  return {
    type: 'hold',
    weight: weight || undefined,
    previousWeight: weight || undefined,
    targetReps: Array.from({ length: p.sets }, (_, i) => Math.max(rangeOf(p, i).repMin, Math.min(ref(i).reps, cap(i)))),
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
  const step = p.repStep ?? 1
  const judged = judgedSets(last, p)
  const weight = last.length ? baseWeight(judged) : p.startWeight
  const atWeight = judged.filter((s) => s.weight === weight)
  const targetReps = Array.from({ length: p.sets }, (_, i) => (atWeight.length ? referenceSet(i, last, atWeight).reps : p.repMin - step) + step)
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

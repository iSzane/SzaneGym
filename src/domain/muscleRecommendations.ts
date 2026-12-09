import type { Exercise, Muscle, ProgressionTrigger } from '@/db/types'
import { MUSCLE_LABELS } from '@/lib/labels'
import { triggerMet } from './progression'

/** Zielkorridor harter Sätze pro Muskel und Woche (wie in der Muskel-Map) */
const MIN_SETS = 6
const MAX_SETS = 12

export interface PlanDayLoad {
  name: string
  /** Sätze des Tages insgesamt */
  sets: number
}

export interface RecommendationInput {
  planName: string
  /** Geplante Sätze pro Woche je Muskel (Hauptmuskel voll, Hilfsmuskel halb; jeder Plantag einmal pro Woche) */
  planned: Map<Muscle, number>
  /** Tatsächliche Sätze pro Woche (Ø der letzten 4 Wochen) */
  actual: Map<Muscle, number>
  days: PlanDayLoad[]
  /** Alle Übungen der Bibliothek */
  exercises: Exercise[]
  /** Übungen, die der Plan schon enthält */
  planExerciseIds: Set<string>
}

export type RecommendationTone = 'low' | 'under' | 'high' | 'warn'

export interface MuscleRecommendation {
  muscle: Muscle
  kind: 'add' | 'reduce' | 'consistency'
  tone: RecommendationTone
  headline: string
  /** Absätze der Erklärung */
  explanation: string[]
  /** Übungsvorschläge (Namen) */
  suggestions: string[]
}

const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('de-DE')
const sets = (n: number) => `${fmt(n)} ${n === 1 ? 'Satz' : 'Sätze'}`

/** Passende Übungen für einen Muskel, die noch nicht im Plan sind – empfohlene und Grundübungen zuerst */
function suggestExercises(muscle: Muscle, input: RecommendationInput): string[] {
  return input.exercises
    .filter((e) => e.primaryMuscle === muscle && !e.archivedAt && !input.planExerciseIds.has(e.id))
    .sort((a, b) => Number(b.isRecommended) - Number(a.isRecommended) || Number(b.category === 'compound') - Number(a.category === 'compound') || a.name.localeCompare(b.name, 'de'))
    .slice(0, 3)
    .map((e) => e.name)
}

/**
 * Empfehlungen für den aktiven Plan: Wo liegt das Wochenvolumen außerhalb von 6–12 harten Sätzen,
 * und wo trainierst du weniger, als der Plan vorsieht? Sortiert nach Dringlichkeit.
 */
export function recommendMuscles(input: RecommendationInput): MuscleRecommendation[] {
  const out: (MuscleRecommendation & { weight: number })[] = []
  const lightestDay = [...input.days].sort((a, b) => a.sets - b.sets)[0]

  for (const [muscle, planned] of input.planned) {
    const label = MUSCLE_LABELS[muscle]
    const actual = input.actual.get(muscle) ?? 0

    if (planned < MIN_SETS) {
      const missing = Math.ceil(MIN_SETS - planned)
      const suggestions = suggestExercises(muscle, input)
      const explanation = [
        planned === 0
          ? `Dein Plan „${input.planName}“ trainiert ${label} gar nicht.`
          : `Dein Plan „${input.planName}“ enthält für ${label} nur ${sets(planned)} pro Woche.`,
        `Für Muskelaufbau gelten ${MIN_SETS}–${MAX_SETS} harte Sätze pro Muskel und Woche als Zielbereich – darunter wächst der Muskel nur langsam. Es fehlen etwa ${sets(missing)}.`,
      ]
      if (suggestions.length > 0) {
        explanation.push(
          `Am einfachsten ergänzt du eine Übung${lightestDay ? ` am ${lightestDay.name} (dort sind es nur ${sets(lightestDay.sets)} insgesamt)` : ''}.`,
        )
      }
      out.push({
        muscle,
        kind: 'add',
        tone: planned < 5 ? 'low' : 'under',
        headline: `${planned === 0 ? 'Nicht im Plan' : `Nur ${sets(planned)} pro Woche`} · ca. ${missing} mehr einplanen`,
        explanation,
        suggestions,
        weight: MIN_SETS - planned,
      })
    } else if (planned > MAX_SETS) {
      const excess = Math.floor(planned - MAX_SETS)
      out.push({
        muscle,
        kind: 'reduce',
        tone: 'high',
        headline: `${sets(planned)} pro Woche · ${excess > 0 ? `ca. ${excess} weniger reichen` : 'am oberen Rand'}`,
        explanation: [
          `Dein Plan „${input.planName}“ sieht für ${label} ${sets(planned)} pro Woche vor – mehr als der Zielbereich von ${MIN_SETS}–${MAX_SETS}.`,
          'Zusätzliche Sätze bringen darüber meist kaum noch Wachstum, kosten aber Erholung. Streiche ein bis zwei Sätze oder eine Übung, wenn du dich dort oft ausgelaugt fühlst.',
        ],
        suggestions: [],
        weight: (planned - MAX_SETS) * 0.5,
      })
    } else if (actual < MIN_SETS && actual < planned * 0.75) {
      out.push({
        muscle,
        kind: 'consistency',
        tone: 'warn',
        headline: `Geplant ${sets(planned)}, real Ø ${sets(actual)}`,
        explanation: [
          `Dein Plan deckt ${label} mit ${sets(planned)} pro Woche gut ab. In den letzten 4 Wochen hast du aber im Schnitt nur ${sets(actual)} pro Woche geschafft.`,
          'Vermutlich fielen Einheiten aus oder Sätze wurden ausgelassen. Mit regelmäßigem Training erreichst du den Zielbereich ohne Planänderung.',
        ],
        suggestions: [],
        weight: (planned - actual) * 0.7,
      })
    }
  }

  return out.sort((a, b) => b.weight - a.weight).map(({ weight: _w, ...r }) => r)
}

export interface ProgressionInput {
  exerciseId: string
  name: string
  muscle: Muscle
  /** Wiederholungen der Arbeitssätze im letzten Training */
  lastReps: number[]
  /** Gewichtsschritt des Plans in kg */
  weightStep: number
  /** Wiederholungsbereich und Steigerungsregel dieser Übung im Plan */
  repMin: number
  repMax: number
  trigger: ProgressionTrigger
}

export interface ProgressionTip {
  exerciseId: string
  name: string
  muscle: Muscle
  /** reps = mehr Wiederholungen, weight = mehr Gewicht */
  kind: 'reps' | 'weight'
  avgReps: number
  headline: string
  explanation: string[]
}

const TRIGGER_TEXT: Record<ProgressionTrigger, string> = {
  majority: 'in mindestens der Hälfte der Sätze',
  all_sets: 'in allen Sätzen',
  first_set: 'im ersten Satz',
}

/**
 * Pro Übung nach den Einstellungen dieser Übung im Plan (Wiederholungsbereich + Steigerungsregel):
 * Ist das Wiederholungsziel erreicht → mehr Gewicht, sonst erst mehr Wiederholungen (Doppelte Progression).
 */
export function recommendProgression(items: ProgressionInput[]): ProgressionTip[] {
  const tips: ProgressionTip[] = []
  for (const it of items) {
    if (it.lastReps.length === 0) continue
    const avg = it.lastReps.reduce((a, b) => a + b, 0) / it.lastReps.length
    const avgText = fmt(avg)
    const range = it.repMin === it.repMax ? `${it.repMax}` : `${it.repMin}–${it.repMax}`
    if (!triggerMet(it.lastReps, it)) {
      tips.push({
        exerciseId: it.exerciseId,
        name: it.name,
        muscle: it.muscle,
        kind: 'reps',
        avgReps: avg,
        headline: `Mehr Wiederholungen · zuletzt Ø ${avgText} Wdh.`,
        explanation: [
          `Beim letzten Training hast du bei ${it.name} im Schnitt ${avgText} Wiederholungen pro Satz geschafft. Für diese Übung ist ${range} Wdh. geplant.`,
          `Bleib beim gleichen Gewicht und versuche in jedem Satz eine Wiederholung mehr. Sobald du ${TRIGGER_TEXT[it.trigger]} ${it.repMax} Wiederholungen schaffst, ist das Gewicht dran.`,
        ],
      })
    } else {
      tips.push({
        exerciseId: it.exerciseId,
        name: it.name,
        muscle: it.muscle,
        kind: 'weight',
        avgReps: avg,
        headline: `Mehr Gewicht · zuletzt Ø ${avgText} Wdh.`,
        explanation: [
          `Beim letzten Training hast du bei ${it.name} ${TRIGGER_TEXT[it.trigger]} ${it.repMax} Wiederholungen geschafft – das obere Ende deines Ziels (${range} Wdh.).`,
          `Erhöhe das Gewicht beim nächsten Mal um etwa ${fmt(it.weightStep)} kg. Die Wiederholungen sinken dann zunächst wieder, die du Training für Training zurück auf ${it.repMax} baust.`,
        ],
      })
    }
  }
  // Gewicht zuerst (dort ist die Steigerung überfällig), dann nach Nähe zum Wiederholungsziel
  const closeness = (t: ProgressionTip) => t.avgReps / (items.find((i) => i.exerciseId === t.exerciseId)?.repMax || 1)
  return tips.sort((a, b) => Number(b.kind === 'weight') - Number(a.kind === 'weight') || closeness(b) - closeness(a))
}

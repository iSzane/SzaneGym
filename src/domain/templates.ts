import type { SzaneGymDB } from '@/db/db'
import { db as defaultDb } from '@/db/db'
import { createPlan, defaultPlanExercise, setActivePlan, uniquePlanName } from '@/db/plans'
import { getSettings, setSetting } from '@/db/settings'
import type { Plan, PlanExercise } from '@/db/types'
import { newId } from '@/lib/id'

/** [Übungsschlüssel, Sätze, Wdh. min, Wdh. max] */
type T = [key: string, sets: number, repMin: number, repMax: number]

export interface PlanTemplate {
  id: string
  name: string
  description: string
  frequency: string
  days: { name: string; exercises: T[] }[]
}

/** Vorlagen – KONZEPT.md Anhang B. Alle Schlüssel müssen in seed/exercises.ts existieren (Test!). */
export const TEMPLATES: PlanTemplate[] = [
  {
    // Lieblingsplan – wird beim ersten App-Start automatisch angelegt (ensureDefaultPlan)
    id: 'ok_uk_ab',
    name: 'OK / UK',
    description: 'Zwei Oberkörper-Tage (A/B) mit Fokus Rücken, Schulter und Arme plus ein Unterkörper-Tag.',
    frequency: '3× pro Woche',
    days: [
      {
        name: 'A Tag',
        exercises: [
          ['pull_up', 2, 6, 12],
          ['shoulder_press_machine', 2, 8, 12],
          ['lat_pulldown_neutral', 2, 8, 12],
          ['smith_incline_press', 2, 8, 12],
          ['seated_cable_row', 2, 8, 12],
          ['reverse_fly_machine', 2, 8, 12],
          ['cable_lateral_raise', 2, 8, 12],
          ['machine_lateral_raise', 2, 8, 12],
          ['preacher_curl_machine', 3, 6, 12],
          ['triceps_pushdown', 2, 8, 12],
          ['hyperextension', 2, 8, 12],
        ],
      },
      {
        name: 'B Tag',
        exercises: [
          ['pull_up', 2, 8, 12],
          ['wide_row_machine', 2, 8, 12],
          ['smith_incline_press', 2, 8, 12],
          ['lat_pulldown', 2, 8, 12],
          ['pec_deck', 2, 8, 12],
          ['cable_lateral_raise', 2, 8, 12],
          ['preacher_curl', 2, 8, 12],
          ['triceps_pushdown', 2, 8, 12],
          ['hyperextension', 2, 8, 12],
        ],
      },
      {
        name: 'UK',
        exercises: [
          ['lying_leg_curl', 3, 6, 12],
          ['leg_press', 3, 6, 12],
          ['leg_extension', 3, 6, 12],
          ['hip_abduction', 3, 6, 12],
          ['hip_adduction', 3, 6, 12],
          ['standing_calf_raise', 3, 6, 12],
          ['hip_thrust_machine', 3, 6, 12],
          ['hyperextension', 3, 6, 12],
        ],
      },
    ],
  },
  {
    id: 'ok_uk_v_form',
    name: 'OK / UK – Fokus Brust & Schulter (V-Form)',
    description: 'Oberkörper/Unterkörper mit Schwerpunkt Brust, Schulter und Rückenbreite. Mo OK · Di UK · Do OK · Fr UK.',
    frequency: '4× pro Woche',
    days: [
      {
        name: 'Oberkörper A',
        exercises: [
          ['shoulder_press_machine', 3, 6, 8],
          ['lat_pulldown_neutral', 2, 8, 10],
          ['chest_press_machine', 3, 6, 8],
          ['seated_cable_row', 2, 8, 10],
          ['reverse_fly_machine', 2, 10, 12],
          ['dumbbell_lateral_raise', 3, 12, 15],
          ['incline_dumbbell_curl', 2, 8, 10],
          ['overhead_cable_extension', 2, 8, 10],
        ],
      },
      {
        name: 'Unterkörper A',
        exercises: [
          ['hack_squat', 3, 6, 8],
          ['hip_thrust_machine', 3, 8, 10],
          ['leg_extension', 2, 8, 10],
          ['seated_leg_curl', 2, 8, 10],
        ],
      },
      {
        name: 'Oberkörper B',
        exercises: [
          ['wide_row_machine', 2, 8, 10],
          ['incline_press_machine', 3, 8, 10],
          ['lat_pulldown', 2, 8, 10],
          ['pec_deck', 2, 10, 12],
          ['machine_lateral_raise', 3, 12, 15],
          ['preacher_curl', 2, 8, 10],
          ['triceps_pushdown', 2, 8, 10],
        ],
      },
      {
        name: 'Unterkörper B',
        exercises: [
          ['romanian_deadlift', 3, 6, 8],
          ['v_squat', 3, 6, 8],
          ['lying_leg_curl', 2, 8, 10],
          ['leg_extension', 2, 8, 10],
        ],
      },
    ],
  },
  {
    id: 'upper_lower',
    name: 'Oberkörper / Unterkörper',
    description: 'Ausgewogener Split, jeder Muskel 2× pro Woche.',
    frequency: '4× pro Woche',
    days: [
      {
        name: 'Oberkörper A',
        exercises: [
          ['bench_press_barbell', 3, 6, 10],
          ['chest_supported_row', 3, 8, 12],
          ['incline_press_dumbbell', 2, 8, 12],
          ['lat_pulldown', 2, 8, 12],
          ['cable_lateral_raise', 3, 10, 15],
          ['overhead_cable_extension', 2, 8, 12],
          ['bayesian_curl', 2, 8, 12],
        ],
      },
      {
        name: 'Unterkörper A',
        exercises: [
          ['hack_squat', 3, 6, 10],
          ['romanian_deadlift', 3, 6, 10],
          ['leg_extension', 2, 10, 15],
          ['seated_leg_curl', 2, 8, 12],
          ['standing_calf_raise', 3, 8, 12],
        ],
      },
      {
        name: 'Oberkörper B',
        exercises: [
          ['shoulder_press_machine', 3, 6, 10],
          ['lat_pulldown_neutral', 3, 6, 10],
          ['chest_press_machine', 2, 8, 12],
          ['seated_cable_row', 2, 8, 12],
          ['dumbbell_lateral_raise', 3, 10, 15],
          ['skull_crusher', 2, 8, 12],
          ['incline_dumbbell_curl', 2, 8, 12],
        ],
      },
      {
        name: 'Unterkörper B',
        exercises: [
          ['leg_press', 3, 8, 12],
          ['hip_thrust', 3, 8, 12],
          ['bulgarian_split_squat', 2, 8, 12],
          ['lying_leg_curl', 2, 8, 12],
          ['seated_calf_raise', 3, 10, 15],
          ['cable_crunch', 2, 10, 15],
        ],
      },
    ],
  },
  {
    id: 'full_body',
    name: 'Ganzkörper A / B',
    description: 'Wenig Zeit? Zwei Ganzkörper-Einheiten im Wechsel.',
    frequency: '3× pro Woche',
    days: [
      {
        name: 'Ganzkörper A',
        exercises: [
          ['squat_barbell', 3, 6, 10],
          ['bench_press_barbell', 3, 6, 10],
          ['chest_supported_row', 3, 8, 12],
          ['seated_leg_curl', 2, 8, 12],
          ['cable_lateral_raise', 2, 10, 15],
          ['bayesian_curl', 2, 8, 12],
        ],
      },
      {
        name: 'Ganzkörper B',
        exercises: [
          ['romanian_deadlift', 3, 6, 10],
          ['shoulder_press_machine', 3, 6, 10],
          ['lat_pulldown', 3, 8, 12],
          ['leg_extension', 2, 10, 15],
          ['incline_press_dumbbell', 2, 8, 12],
          ['overhead_cable_extension', 2, 8, 12],
        ],
      },
    ],
  },
  {
    id: 'ppl',
    name: 'Push / Pull / Beine',
    description: 'Klassischer 3er-Split – 1× oder 2× pro Woche durchlaufen.',
    frequency: '3–6× pro Woche',
    days: [
      {
        name: 'Push',
        exercises: [
          ['bench_press_barbell', 3, 6, 10],
          ['incline_press_dumbbell', 2, 8, 12],
          ['shoulder_press_machine', 2, 6, 10],
          ['cable_lateral_raise', 3, 10, 15],
          ['overhead_cable_extension', 2, 8, 12],
          ['triceps_pushdown', 2, 10, 15],
        ],
      },
      {
        name: 'Pull',
        exercises: [
          ['lat_pulldown', 3, 6, 10],
          ['chest_supported_row', 3, 8, 12],
          ['seated_cable_row', 2, 8, 12],
          ['reverse_fly_machine', 2, 10, 15],
          ['bayesian_curl', 2, 8, 12],
          ['hammer_curl', 2, 8, 12],
        ],
      },
      {
        name: 'Beine',
        exercises: [
          ['hack_squat', 3, 6, 10],
          ['romanian_deadlift', 3, 6, 10],
          ['leg_extension', 2, 10, 15],
          ['seated_leg_curl', 2, 8, 12],
          ['standing_calf_raise', 3, 8, 12],
          ['cable_crunch', 2, 10, 15],
        ],
      },
    ],
  },
]

export async function createPlanFromTemplate(templateId: string, db: SzaneGymDB = defaultDb): Promise<Plan> {
  const tpl = TEMPLATES.find((t) => t.id === templateId)
  if (!tpl) throw new Error('Vorlage nicht gefunden')

  return db.transaction('rw', [db.plans, db.planDays, db.planExercises, db.exercises, db.settings], async () => {
    const plan = await createPlan(await uniquePlanName(tpl.name, db), db)
    for (const [dayIndex, day] of tpl.days.entries()) {
      const dayId = newId()
      await db.planDays.add({ id: dayId, planId: plan.id, name: day.name, orderIndex: dayIndex })
      const rows: PlanExercise[] = []
      for (const [i, [key, sets, repMin, repMax]] of day.exercises.entries()) {
        const exercise = await db.exercises.where('key').equals(key).first()
        if (!exercise) continue
        rows.push({
          id: newId(),
          planDayId: dayId,
          orderIndex: i,
          ...(await defaultPlanExercise(exercise, db)),
          sets,
          repMin,
          repMax,
        })
      }
      await db.planExercises.bulkAdd(rows)
    }
    return plan
  })
}

/** Vorlage, die beim ersten Start automatisch als aktiver Plan angelegt wird */
export const DEFAULT_TEMPLATE_ID = 'ok_uk_ab'

/**
 * Beim allerersten Start den Standardplan anlegen und aktivieren – nur einmal und nur, wenn es noch keine Pläne gibt
 * (wer schon Pläne hat oder den Standardplan löscht, bekommt ihn nicht erneut).
 */
export async function ensureDefaultPlan(db: SzaneGymDB = defaultDb): Promise<void> {
  const settings = await getSettings(db)
  if (settings.defaultPlanCreated) return
  if ((await db.plans.count()) === 0) {
    const plan = await createPlanFromTemplate(DEFAULT_TEMPLATE_ID, db)
    await setActivePlan(plan.id, db)
  }
  await setSetting('defaultPlanCreated', true, db)
}

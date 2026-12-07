import type { Equipment, Muscle } from '@/db/types'

export const MUSCLE_LABELS: Record<Muscle, string> = {
  chest: 'Brust',
  lats: 'Latissimus',
  upper_back: 'Oberer Rücken',
  lower_back: 'Unterer Rücken',
  front_delts: 'Vordere Schulter',
  side_delts: 'Seitliche Schulter',
  rear_delts: 'Hintere Schulter',
  biceps: 'Bizeps',
  triceps: 'Trizeps',
  forearms: 'Unterarme',
  quads: 'Quadrizeps',
  hamstrings: 'Beinbizeps',
  glutes: 'Gesäß',
  adductors: 'Adduktoren',
  calves: 'Waden',
  abs: 'Bauch',
}

export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  barbell: 'Langhantel',
  dumbbell: 'Kurzhantel',
  ez_bar: 'SZ-Stange',
  machine: 'Maschine',
  cable: 'Kabelzug',
  smith: 'Multipresse',
  bodyweight: 'Körpergewicht',
}

/** Standard-Gewichtsschritt für die Progression je Equipment (kg) – KONZEPT.md Kap. 4.5 */
export const DEFAULT_WEIGHT_STEP: Record<Equipment, number> = {
  barbell: 2.5,
  dumbbell: 2,
  ez_bar: 2.5,
  machine: 2.5,
  cable: 2.5,
  smith: 2.5,
  bodyweight: 0,
}

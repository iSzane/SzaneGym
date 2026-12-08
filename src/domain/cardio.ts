// Ausdauertraining – reine Funktionen. Wochenziel nach WHO: 150 Minuten mäßige Intensität pro Woche
// (intensive Minuten zählen doppelt). Keine medizinische Beratung.

export const CARDIO_TYPES = ['run', 'bike', 'walk', 'row', 'swim', 'other'] as const
export type CardioType = (typeof CARDIO_TYPES)[number]

export const CARDIO_TYPE_LABELS: Record<CardioType, string> = {
  run: 'Laufen',
  bike: 'Radfahren',
  walk: 'Gehen / Wandern',
  row: 'Rudern',
  swim: 'Schwimmen',
  other: 'Sonstiges',
}

export const CARDIO_INTENSITIES = ['easy', 'moderate', 'hard'] as const
export type CardioIntensity = (typeof CARDIO_INTENSITIES)[number]

export const CARDIO_INTENSITY_LABELS: Record<CardioIntensity, { label: string; hint: string }> = {
  easy: { label: 'Locker', hint: 'Zone 2: du kannst in ganzen Sätzen sprechen' },
  moderate: { label: 'Zügig', hint: 'Sprechen geht nur in kurzen Sätzen' },
  hard: { label: 'Hart', hint: 'Intervalle: nur noch einzelne Worte' },
}

export const WEEKLY_TARGET_MINUTES = 150

export interface CardioSessionLike {
  date: number
  minutes: number
  intensity: CardioIntensity
}

export interface WeekTotals {
  easy: number
  moderate: number
  hard: number
  /** Minuten insgesamt */
  total: number
  /** WHO-Äquivalent: harte Minuten zählen doppelt */
  equivalent: number
  /** Anzahl Einheiten */
  count: number
}

export const emptyWeek = (): WeekTotals => ({ easy: 0, moderate: 0, hard: 0, total: 0, equivalent: 0, count: 0 })

export function addSession(week: WeekTotals, s: Pick<CardioSessionLike, 'minutes' | 'intensity'>): WeekTotals {
  const next = { ...week }
  next[s.intensity] += s.minutes
  next.total += s.minutes
  next.equivalent += s.intensity === 'hard' ? s.minutes * 2 : s.minutes
  next.count += 1
  return next
}

/** Summe der Einheiten in [weekStart, weekStart + 7 Tage) */
export function weekTotals(sessions: CardioSessionLike[], weekStart: number): WeekTotals {
  const end = weekStart + 7 * 86_400_000
  return sessions.filter((s) => s.date >= weekStart && s.date < end).reduce(addSession, emptyWeek())
}

/** Fortschritt zum Wochenziel, 0–1 (darüber bleibt es bei 1) */
export function targetProgress(week: WeekTotals, target = WEEKLY_TARGET_MINUTES): number {
  return Math.min(1, week.equivalent / target)
}

/** Montag 00:00 (lokale Zeit) der Woche, in der `at` liegt */
export function weekStartOf(at: number): number {
  const d = new Date(at)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return d.getTime()
}

/** Wochen-Starts der letzten n Wochen (älteste zuerst, letzte = aktuelle Woche) */
export function lastWeekStarts(now: number, n: number): number[] {
  const first = new Date(weekStartOf(now))
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(first)
    d.setDate(d.getDate() - 7 * (n - 1 - i))
    return d.getTime()
  })
}

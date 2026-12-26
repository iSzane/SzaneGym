/**
 * Geschätztes Trainingsende. Jeder offene Satz kostet laut Plan „Pause davor + ~45 s Satz“. Darauf kommt dein Tempo:
 * wie lange du heute zwischen zwei Sätzen wirklich gebraucht hast (Gerätewechsel, Einstellen, Trinken …) im Vergleich
 * zum Plan. Am Anfang zählt vor allem der Plan, mit jedem Satz mehr dein Tempo – so springt die Zeit nicht.
 */
export interface EtaExercise {
  restSeconds?: number
  skipped?: boolean
  sets: { completedAt?: number; setType?: string }[]
}

const SET_SECONDS = 45
const WARMUP_REST = 60
const DEFAULT_REST = 120
/** So viele Sätze „nach Plan“ stecken als Vorwissen im Tempo – erst danach überwiegt das eigene */
const PRIOR_SETS = 6
/** Einzelne lange Unterbrechungen (Telefonat, Gerät besetzt) zählen höchstens so viel mal wie geplant */
const MAX_INTERVAL = 3
const PACE_RANGE = [0.6, 2] as const

/** Geplante Dauer eines Trainingstags: Sätze × (Pause + 45 s), auf 5 min gerundet */
export function estimateDayMinutes(exercises: { sets: number; restSeconds: number }[]): number {
  return Math.round(exercises.reduce((a, e) => a + e.sets * (e.restSeconds + SET_SECONDS), 0) / 60 / 5) * 5
}

export function estimateWorkoutEnd(startedAt: number, exercises: EtaExercise[], now: number): number | undefined {
  const all = exercises.flatMap((e) => e.sets.map((s) => ({ at: s.completedAt, skipped: e.skipped, rest: s.setType === 'warmup' ? WARMUP_REST : (e.restSeconds ?? DEFAULT_REST) })))
  const open = all.filter((s) => !s.at && !s.skipped)
  if (open.length === 0) return undefined
  const done = all.filter((s) => s.at).sort((a, b) => a.at! - b.at!)

  // Tempo: gebrauchte ggü. geplanter Zeit zwischen je zwei erledigten Sätzen
  let actual = 0
  let planned = 0
  for (let i = 1; i < done.length; i++) {
    const plan = (done[i - 1]!.rest + SET_SECONDS) * 1000
    planned += plan
    actual += Math.min(done[i]!.at! - done[i - 1]!.at!, plan * MAX_INTERVAL)
  }
  const prior = done.length > 1 ? (planned / (done.length - 1)) * PRIOR_SETS : 1
  const pace = Math.min(PACE_RANGE[1], Math.max(PACE_RANGE[0], (actual + prior) / (planned + prior)))

  // Gerechnet ab dem letzten Satz: Während der Pause bleibt das Ende stehen, statt jede Sekunde mitzuwandern
  const last = done[done.length - 1]
  const step = (rest: number) => (rest + SET_SECONDS) * 1000 * pace
  const nextSet = Math.max(now, (last?.at ?? startedAt) + step(last?.rest ?? WARMUP_REST))
  return nextSet + open.slice(0, -1).reduce((a, s) => a + step(s.rest), 0)
}

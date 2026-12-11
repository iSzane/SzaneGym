/**
 * Geschätztes Trainingsende: offene Sätze × Zeit pro Satz.
 * Zeit pro Satz: anfangs aus dem Plan (Pause + ~45 s Satz), ab 3 erledigten Sätzen dein echtes Tempo
 * in diesem Training (inkl. Gerätewechsel, Einstellen, Trinken …).
 */
export interface EtaExercise {
  restSeconds?: number
  skipped?: boolean
  sets: { completedAt?: number; setType?: string }[]
}

const SET_SECONDS = 45
const WARMUP_REST = 60
const DEFAULT_REST = 120
const MIN_DONE_FOR_PACE = 3

export function estimateWorkoutEnd(startedAt: number, exercises: EtaExercise[], now: number): number | undefined {
  const done = exercises.flatMap((e) => e.sets.filter((s) => s.completedAt))
  const open = exercises
    .filter((e) => !e.skipped)
    .flatMap((e) => e.sets.filter((s) => !s.completedAt).map((s) => ({ rest: s.setType === 'warmup' ? WARMUP_REST : (e.restSeconds ?? DEFAULT_REST) })))
  if (open.length === 0) return undefined

  let remainingMs: number
  if (done.length >= MIN_DONE_FOR_PACE) {
    const lastDone = Math.max(...done.map((s) => s.completedAt!))
    const pace = (lastDone - startedAt) / done.length
    remainingMs = pace * open.length
  } else {
    remainingMs = open.reduce((a, s) => a + (s.rest + SET_SECONDS) * 1000, 0)
  }
  return now + remainingMs
}

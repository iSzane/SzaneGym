import { describe, expect, it } from 'vitest'
import { estimateWorkoutEnd } from './workoutEta'

const MIN = 60_000
const T0 = 1_000_000_000

describe('geschätztes Trainingsende', () => {
  it('am Anfang aus dem Plan: Pause + 45 s pro offenem Satz, Aufwärmsätze mit 60 s Pause', () => {
    const ex = [
      { restSeconds: 90, sets: [{ setType: 'warmup' }, {}, {}] },
      { restSeconds: 120, sets: [{}, {}] },
    ]
    // 105 + 135 + 135 + 165 + 165 = 705 s
    expect(estimateWorkoutEnd(T0, ex, T0)).toBe(T0 + 705_000)
  })

  it('ab 3 erledigten Sätzen zählt das echte Tempo', () => {
    const ex = [{ restSeconds: 60, sets: [{ completedAt: T0 + 4 * MIN }, { completedAt: T0 + 8 * MIN }, { completedAt: T0 + 12 * MIN }, {}, {}] }]
    // 4 min pro Satz, 2 offen → 8 min ab jetzt
    expect(estimateWorkoutEnd(T0, ex, T0 + 13 * MIN)).toBe(T0 + 21 * MIN)
  })

  it('übersprungene Übungen zählen nicht, alles erledigt → kein Ende', () => {
    expect(estimateWorkoutEnd(T0, [{ skipped: true, sets: [{}, {}] }, { restSeconds: 60, sets: [{}] }], T0)).toBe(T0 + 105_000)
    expect(estimateWorkoutEnd(T0, [{ sets: [{ completedAt: T0 + MIN }] }], T0 + 2 * MIN)).toBeUndefined()
  })
})

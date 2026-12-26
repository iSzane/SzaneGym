import { describe, expect, it } from 'vitest'
import { estimateDayMinutes, estimateWorkoutEnd, type EtaExercise } from './workoutEta'

const MIN = 60_000
const T0 = 1_000_000_000

/** Eine Übung mit 90 s Pause: erledigte Sätze zu den genannten Minuten, dazu offene */
const exercise = (doneAtMin: number[], open: number): EtaExercise[] => [
  { restSeconds: 90, sets: [...doneAtMin.map((m) => ({ completedAt: T0 + m * MIN })), ...Array.from({ length: open }, () => ({}))] },
]
const minutesLeft = (end: number | undefined, now: number) => (end! - now) / MIN

describe('geschätztes Trainingsende', () => {
  it('am Anfang aus dem Plan: Zeit bis zum ersten Satz, danach Pause + 45 s, Aufwärmsätze mit 60 s Pause', () => {
    const ex = [
      { restSeconds: 90, sets: [{ setType: 'warmup' }, {}, {}] },
      { restSeconds: 120, sets: [{}, {}] },
    ]
    // 105 (bis Satz 1) + 105 + 135 + 135 + 165 = 645 s
    expect(estimateWorkoutEnd(T0, ex, T0)).toBe(T0 + 645_000)
  })

  it('steht während der Pause still und wandert erst, wenn der nächste Satz überfällig ist', () => {
    const ex = exercise([2, 4.25], 4)
    const end = estimateWorkoutEnd(T0, ex, T0 + 4.5 * MIN)
    expect(estimateWorkoutEnd(T0, ex, T0 + 6 * MIN)).toBe(end)
    expect(estimateWorkoutEnd(T0, ex, T0 + 10 * MIN)!).toBeGreaterThan(end!)
  })

  it('springt nicht nach dem dritten Satz: das Tempo fließt nach und nach ein', () => {
    // Doppelt so langsam wie geplant (4,5 statt 2,25 min je Satz), spät losgelegt (10 min bis zum ersten Satz)
    const times = [10, 14.5, 19, 23.5, 28, 32.5]
    const ends = [1, 2, 3, 4, 5, 6].map((n) => estimateWorkoutEnd(T0, exercise(times.slice(0, n), 20 - n), T0 + times[n - 1]! * MIN)!)
    for (let i = 1; i < ends.length; i++) expect(Math.abs(ends[i]! - ends[i - 1]!) / MIN).toBeLessThan(10)
    // (früher sprang das Ende hier um mehr als 60 min nach hinten)
    // Die Zeit vor dem ersten Satz zählt nicht als Tempo
    expect(minutesLeft(ends[2], T0 + 19 * MIN)).toBeLessThan(17 * 3)
  })

  it('nach vielen Sätzen überwiegt das eigene Tempo', () => {
    // 20 Sätze im Abstand von 4 min (Plan 2,25 min): Rest von 5 Sätzen Richtung 4 min je Satz
    const ex = exercise(Array.from({ length: 20 }, (_, i) => i * 4), 5)
    const left = minutesLeft(estimateWorkoutEnd(T0, ex, T0 + 76 * MIN), T0 + 76 * MIN) / 5
    expect(left).toBeGreaterThan(3.5)
    expect(left).toBeLessThan(4)
  })

  it('eine einzelne lange Unterbrechung verschiebt das Tempo nur wenig', () => {
    const steady = exercise([0, 2.25, 4.5, 6.75], 10)
    const paused = exercise([0, 2.25, 4.5, 34.5], 10)
    const a = minutesLeft(estimateWorkoutEnd(T0, steady, T0 + 6.75 * MIN), T0 + 6.75 * MIN)
    const b = minutesLeft(estimateWorkoutEnd(T0, paused, T0 + 34.5 * MIN), T0 + 34.5 * MIN)
    expect(b / a).toBeLessThan(1.3)
  })

  it('übersprungene Übungen zählen nicht, alles erledigt → kein Ende', () => {
    expect(estimateWorkoutEnd(T0, [{ skipped: true, sets: [{}, {}] }, { restSeconds: 60, sets: [{}] }], T0)).toBe(T0 + 105_000)
    expect(estimateWorkoutEnd(T0, [{ sets: [{ completedAt: T0 + MIN }] }], T0 + 2 * MIN)).toBeUndefined()
  })

  it('geplante Dauer eines Trainingstags auf 5 min gerundet', () => {
    expect(estimateDayMinutes([{ sets: 3, restSeconds: 150 }, { sets: 3, restSeconds: 90 }])).toBe(15)
    expect(estimateDayMinutes([])).toBe(0)
  })
})

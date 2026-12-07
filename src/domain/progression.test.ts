import { describe, expect, it } from 'vitest'
import { dismissedSuggestion, e1rm, suggestNext, triggerMet, type ProgressionParams } from './progression'

const p = (over: Partial<ProgressionParams> = {}): ProgressionParams => ({
  sets: 3,
  repMin: 8,
  repMax: 12,
  targetRir: 1,
  weightStep: 2.5,
  trigger: 'majority',
  ...over,
})
const sets = (w: number, ...reps: number[]) => reps.map((r) => ({ weight: w, reps: r }))

describe('Auslöser', () => {
  it('Mehrheit: 2 von 3 bzw. 1 von 2', () => {
    expect(triggerMet([12, 12, 9], p())).toBe(true)
    expect(triggerMet([12, 11, 9], p())).toBe(false)
    expect(triggerMet([10, 8], p({ repMin: 6, repMax: 10 }))).toBe(true)
  })
  it('Mehrheit verlangt übrige Sätze ≥ min', () => {
    expect(triggerMet([12, 12, 7], p())).toBe(false)
  })
  it('Alle / Erster', () => {
    expect(triggerMet([12, 12, 11], p({ trigger: 'all_sets' }))).toBe(false)
    expect(triggerMet([12, 8, 6], p({ trigger: 'first_set' }))).toBe(true)
  })
})

describe('Vorschlag', () => {
  it('Beispiel KONZEPT 4.3 – Woche 1: Wdh. ↑', () => {
    const s = suggestNext(sets(80, 11, 10, 8), [], p())
    expect(s.type).toBe('reps_up')
    expect(s.weight).toBe(80)
    expect(s.targetReps).toEqual([12, 11, 9])
  })

  it('Beispiel KONZEPT 4.3 – Woche 2: Gewicht ↑ mit e1RM-Zielen', () => {
    const s = suggestNext(sets(80, 12, 12, 9), [], p())
    expect(s.type).toBe('weight_up')
    expect(s.weight).toBe(82.5)
    expect(s.previousWeight).toBe(80)
    expect(s.targetReps).toEqual([10, 10, 8])
  })

  it('2 Sätze 6–10: 100 × 10, 8 → 102,5 kg', () => {
    const s = suggestNext(sets(100, 10, 8), [], p({ sets: 2, repMin: 6, repMax: 10 }))
    expect(s.weight).toBe(102.5)
  })

  it('sehr leichte Sätze (RIR 4) → doppelter Schritt', () => {
    const last = sets(80, 12, 12, 12).map((x) => ({ ...x, rir: 4 }))
    expect(suggestNext(last, [], p()).weight).toBe(85)
  })

  it('Reserve im letzten Training: +1 Wdh. je RIR (höchstens +3), ohne RIR +1', () => {
    const last = [{ weight: 80, reps: 8, rir: 2 }, { weight: 80, reps: 8, rir: 1 }, { weight: 80, reps: 8, rir: 0 }, { weight: 80, reps: 8 }]
    const s = suggestNext(last, [], p({ sets: 4 }))
    expect(s.type).toBe('reps_up')
    expect(s.targetReps).toEqual([10, 9, 9, 9])
    const big = suggestNext([{ weight: 80, reps: 8, rir: 5 }, { weight: 80, reps: 8, rir: 5 }], [], p({ sets: 2 }))
    expect(big.targetReps).toEqual([11, 11])
    const capped = suggestNext([{ weight: 80, reps: 11, rir: 3 }, { weight: 80, reps: 9, rir: 3 }], [], p({ sets: 2 }))
    expect(capped.targetReps).toEqual([12, 12])
  })

  it('zweimal unter min → Gewicht ↓', () => {
    const s = suggestNext(sets(80, 7, 6, 6), sets(80, 8, 7, 6), p())
    expect(s.type).toBe('weight_down')
    expect(s.weight).toBe(76)
  })

  it('einmal unter min → halten', () => {
    const s = suggestNext(sets(80, 9, 7, 6), [], p())
    expect(s.type).toBe('hold')
    expect(s.targetReps).toEqual([9, 8, 8])
  })

  it('ohne Historie: Startgewicht und min-Wdh.', () => {
    const s = suggestNext([], [], p({ startWeight: 40 }))
    expect(s).toEqual({ type: 'first', weight: 40, targetReps: [8, 8, 8] })
  })

  it('Körpergewicht: Wdh. über max hinaus', () => {
    const s = suggestNext(sets(0, 12, 12, 12), [], p({ weightStep: 0 }))
    expect(s.type).toBe('reps_up')
    expect(s.targetReps).toEqual([13, 13, 13])
  })

  it('verworfen: gleiches Gewicht, letzte Wdh. + 1', () => {
    const s = dismissedSuggestion(sets(80, 12, 12, 9), p())
    expect(s.weight).toBe(80)
    expect(s.targetReps).toEqual([13, 13, 10])
  })

  it('e1RM', () => {
    expect(e1rm(100, 1)).toBe(100)
    expect(e1rm(100, 10)).toBeCloseTo(133.33, 1)
  })
})

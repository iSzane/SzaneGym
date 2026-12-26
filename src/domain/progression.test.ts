import { describe, expect, it } from 'vitest'
import { dismissedSuggestion, e1rm, suggestNext, triggerMet, type ProgressionParams } from './progression'

const p = (over: Partial<ProgressionParams> = {}): ProgressionParams => ({
  sets: 3,
  repMin: 8,
  repMax: 12,
  targetRir: 1,
  weightStep: 2.5,
  ...over,
})
const sets = (w: number, ...reps: number[]) => reps.map((r) => ({ weight: w, reps: r }))

describe('Auslöser: alle geplanten Sätze am Maximum', () => {
  it('jeder Satz muss das Maximum erreichen – auch bei 2 Sätzen (2 von 2)', () => {
    expect(triggerMet([12, 12, 12], p())).toBe(true)
    expect(triggerMet([12, 12, 11], p())).toBe(false)
    expect(triggerMet([10, 10], p({ sets: 2, repMax: 10 }))).toBe(true)
    expect(triggerMet([10, 8], p({ sets: 2, repMax: 10 }))).toBe(false)
  })
  it('fehlende Sätze zählen als nicht geschafft', () => {
    expect(triggerMet([12], p())).toBe(false)
    expect(triggerMet([12, 12], p())).toBe(false)
    expect(suggestNext(sets(100, 12), [], p()).type).toBe('reps_up')
  })
  it('ein Satz mit gesenktem Gewicht verhindert die Steigerung', () => {
    const s = suggestNext([...sets(100, 12, 12), ...sets(90, 12)], [], p())
    expect(s.type).not.toBe('weight_up')
    expect(s.weight).toBe(100)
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
    const s = suggestNext(sets(80, 12, 12, 12), [], p())
    expect(s.type).toBe('weight_up')
    expect(s.weight).toBe(82.5)
    expect(s.previousWeight).toBe(80)
    expect(s.targetReps).toEqual([10, 10, 10])
    expect(suggestNext(sets(80, 12, 12, 9), [], p()).type).toBe('reps_up')
  })

  it('2 Sätze 6–10: erst 100 × 10, 10 → 102,5 kg (10, 8 reicht nicht)', () => {
    expect(suggestNext(sets(100, 10, 8), [], p({ sets: 2, repMin: 6, repMax: 10 })).weight).toBe(100)
    expect(suggestNext(sets(100, 10, 10), [], p({ sets: 2, repMin: 6, repMax: 10 })).weight).toBe(102.5)
  })

  it('sehr leichte Sätze (RIR „3+“) → doppelter Schritt', () => {
    const last = sets(80, 12, 12, 12).map((x) => ({ ...x, rir: 3 }))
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
    expect(s.weight).toBe(75) // 80 − 5 % = 76 → auf ganze 2,5er-Schritte: 75
  })

  it('Absenken landet immer auf einstellbaren Gewichten (≈ 5 %, mind. ein Schritt)', () => {
    const down = (w: number, step = 2.5) => suggestNext(sets(w, 6, 5, 5), sets(w, 7, 6, 5), p({ weightStep: step })).weight
    expect(down(102.5)).toBe(95)
    expect(down(85)).toBe(80)
    expect(down(20)).toBe(17.5)
    expect(down(50, 4)).toBe(46)
    expect(down(140, 20)).toBe(120)
  })

  it('Gerät: Absenken auch von der höchsten Stufe, um ≈ 5 % statt nur einer Zwischenstufe', () => {
    const lat = [5, 12.5, 20, 27.5, 35, 42.5, 50, 60, 70, 80, 90, 100, 110, 120, 130]
    const top = suggestNext(sets(130, 6, 5, 5), sets(130, 7, 6, 5), p({ weightSteps: lat }))
    expect(top.type).toBe('weight_down')
    expect(top.weight).toBe(120)
    const fine = [65, 67.5, 70, 72, 74.5, 77]
    expect(suggestNext(sets(77, 6, 5, 5), sets(77, 7, 6, 5), p({ weightSteps: fine })).weight).toBe(72)
    // tiefer als die unterste Stufe geht nicht
    expect(suggestNext(sets(5, 6, 5, 5), sets(5, 7, 6, 5), p({ weightSteps: lat })).type).toBe('hold')
  })

  it('Startgewicht wird auf die nächste Gerätestufe gesetzt', () => {
    const lat = [5, 12.5, 20, 27.5, 35, 42.5, 50]
    expect(suggestNext([], [], p({ startWeight: 37.5, weightSteps: lat })).weight).toBe(35)
    expect(suggestNext([], [], p({ startWeight: 38, weightSteps: lat })).weight).toBe(35)
    expect(suggestNext([], [], p({ startWeight: 40, weightSteps: lat })).weight).toBe(42.5)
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

describe('RIR und Ziel-RIR', () => {
  it('Doppelschritt nur, wenn ALLE Sätze sehr viel Reserve haben („3+“, bei höherem Ziel-RIR 3 mehr)', () => {
    const withRir = (...r: (number | undefined)[]) => r.map((rir) => ({ weight: 80, reps: 12, rir }))
    expect(suggestNext(withRir(3, 3, 3), [], p({ targetRir: 1 })).weight).toBe(85)
    expect(suggestNext(withRir(3, 3, 3), [], p({ targetRir: 0 })).weight).toBe(85)
    expect(suggestNext(withRir(3, 3, 3), [], p({ targetRir: 2 })).weight).toBe(82.5)
    expect(suggestNext(withRir(4, undefined, undefined), [], p({ targetRir: 1 })).weight).toBe(82.5)
    expect(suggestNext(withRir(4, 4, 2), [], p({ targetRir: 1 })).weight).toBe(82.5)
    // Ziel-RIR 2 → erst ab RIR 5 doppelt
    expect(suggestNext(withRir(4, 4, 4), [], p({ targetRir: 2 })).weight).toBe(82.5)
    expect(suggestNext(withRir(5, 5, 5), [], p({ targetRir: 2 })).weight).toBe(85)
  })
})

describe('Gerät nachträglich zugeordnet', () => {
  const cable = [2.5, 5, 7.5, 10, 12.5, 15, 17.5, 21.25, 25]
  it('Halten bzw. mehr Wdh.: Geschafftes Gewicht ohne passende Stufe bleibt stehen', () => {
    expect(suggestNext(sets(20, 10, 9), [], p({ sets: 2, repMin: 8, repMax: 10, weightSteps: cable })).weight).toBe(20)
    expect(suggestNext(sets(20, 7, 7), [], p({ sets: 2, repMin: 8, repMax: 10, weightSteps: cable })).weight).toBe(20)
    expect(suggestNext(sets(16, 9, 9), [], p({ sets: 2, repMin: 8, repMax: 10, weightSteps: cable })).weight).toBe(16)
    // Stufe vorhanden → unverändert
    expect(suggestNext(sets(17.5, 9, 9), [], p({ sets: 2, repMin: 8, repMax: 10, weightSteps: cable })).weight).toBe(17.5)
  })
  it('Steigern geht von einem Zwischengewicht auf die nächste Stufe darüber', () => {
    expect(suggestNext(sets(20, 10, 10), [], p({ sets: 2, repMin: 8, repMax: 10, weightSteps: cable })).weight).toBe(21.25)
  })
})

describe('Gewichtsübungen fallen nie auf 0 kg', () => {
  it('senkt nicht unter einen Gewichtsschritt', () => {
    const r = suggestNext(sets(2.5, 5), sets(2.5, 5), p({ sets: 1 }))
    expect(r.type).toBe('hold')
    expect(r.weight).toBe(2.5)
    expect(suggestNext(sets(5, 5), sets(5, 5), p({ sets: 1 })).weight).toBe(2.5)
  })
  it('steigert auch von 0 kg aus (statt endlos Wiederholungen)', () => {
    const r = suggestNext(sets(0, 12, 12, 12), [], p())
    expect(r.type).toBe('weight_up')
    expect(r.weight).toBe(2.5)
  })
  it('reines Körpergewicht bleibt bei Wiederholungen', () => {
    expect(suggestNext(sets(0, 12, 12, 12), [], p({ loadOffset: 80 })).type).toBe('reps_up')
  })
})

describe('Sätze mit unterschiedlichem Gewicht', () => {
  it('ein schwererer Satz wird zum neuen Arbeitsgewicht, gesteigert wird erst, wenn alle Sätze so weit sind', () => {
    const s = suggestNext([...sets(50, 12, 12), ...sets(55, 12)], [], p())
    expect(s).toMatchObject({ type: 'reps_up', weight: 55 })
  })
  it('geschafft ist geschafft: 48, 48, 50 → 50', () => {
    const s = suggestNext([...sets(48, 10, 9), ...sets(50, 8)], [], p())
    expect(s).toMatchObject({ type: 'reps_up', weight: 50, targetReps: [8, 8, 9] })
    // Unter dem Minimum zählt es nicht als geschafft
    expect(suggestNext([...sets(48, 10, 9), ...sets(50, 7)], [], p()).weight).toBe(48)
  })
  it('Wdh.-Ziele kommen nur von Sätzen mit dem Arbeitsgewicht', () => {
    expect(suggestNext([...sets(54, 12), ...sets(61, 10, 8)], [], p({ repMin: 6 }))).toMatchObject({ weight: 61, targetReps: [10, 11, 9] })
  })
  it('mehr als das Maximum geschafft: das bleibt das Ziel, bis alle Sätze so weit sind', () => {
    const q = p({ repMin: 6, repMax: 8 })
    expect(suggestNext(sets(41.5, 9, 7, 5), [], q)).toMatchObject({ type: 'hold', targetReps: [9, 7, 6] })
    expect(suggestNext(sets(40, 12, 8, 6), [], q)).toMatchObject({ type: 'reps_up', targetReps: [12, 8, 7] })
    // Ein letztes Mal nicht gemachter Satz geht nur bis zum Maximum
    expect(suggestNext(sets(131, 14, 14), [], p({ repMin: 8, repMax: 12 }))).toMatchObject({ type: 'reps_up', targetReps: [14, 14, 12] })
  })
  it('leichter wird es erst, wenn kein Satz mehr das Minimum schafft', () => {
    const before = sets(40, 7, 7, 7)
    expect(suggestNext(sets(40, 9, 7, 5), before, p())).toMatchObject({ type: 'hold', weight: 40 })
    expect(suggestNext(sets(40, 7, 6, 5), before, p()).type).toBe('weight_down')
  })
  it('Sätze von einem anderen Trainingstag werden an dessen Bereich gemessen', () => {
    const other = (repMin: number, repMax: number, ...reps: number[]) => sets(54, ...reps).map((s) => ({ ...s, repMin, repMax }))
    // Mit 6–12 trainiert: 7 Wdh. sind dort geschafft, auch wenn heute 10–12 dran sind
    expect(suggestNext(other(6, 12, 12, 10, 7), [], p({ repMin: 10, sets: 2 }))).toMatchObject({ type: 'reps_up', weight: 54, targetReps: [12, 11] })
    // Am Tag mit 6–8 ausgereizt, heute sind 8–12 dran: mit mehr Gewicht wären es weniger als 8
    expect(suggestNext(other(6, 8, 8, 8, 8), [], p())).toMatchObject({ type: 'reps_up', weight: 54 })
    // … am Tag selbst wird gesteigert
    expect(suggestNext(sets(54, 8, 8, 8), [], p({ repMin: 6, repMax: 8 })).type).toBe('weight_up')
  })
  it('ein schwererer Satz unter dem Maximum schon', () => {
    expect(suggestNext([...sets(50, 12, 12), ...sets(55, 9)], [], p()).type).toBe('reps_up')
  })
  it('ein im Plan festgelegtes leichteres Gewicht zählt nicht als abgespeckt', () => {
    const setPlans = [{ repMin: 8, repMax: 12 }, { repMin: 8, repMax: 12 }, { repMin: 12, repMax: 15, weight: 40 }]
    const last = [...sets(52.5, 12, 12), ...sets(40, 13)]
    expect(suggestNext(last, [], p({ repMax: 15, setPlans })).weight).toBe(55)
    expect(suggestNext(last, [], p({ repMax: 15 })).type).toBe('reps_up')
  })
  it('jeder Satz wird an seinem eigenen Wdh.-Bereich gemessen', () => {
    const setPlans = [{ repMin: 6, repMax: 8 }, { repMin: 10, repMax: 15 }]
    const q = p({ sets: 2, repMin: 6, repMax: 15, setPlans })
    expect(suggestNext(sets(60, 8, 15), [], q).type).toBe('weight_up')
    expect(suggestNext(sets(60, 8, 12), [], q).targetReps).toEqual([8, 13])
  })
})

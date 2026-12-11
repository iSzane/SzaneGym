import { describe, expect, it } from 'vitest'
import { generateStack, normalizeWeights, parseWeights, stackMove, stepDown, stepUp, typicalStep } from './machines'
import { suggestNext, type ProgressionParams } from './progression'

describe('Gewichtsstufen', () => {
  it('erzeugt gleichmäßige Stapel', () => {
    expect(generateStack(10, 10, 50)).toEqual([10, 20, 30, 40, 50])
    expect(generateStack(2.5, 2.5, 10)).toEqual([2.5, 5, 7.5, 10])
    expect(generateStack(10, 0, 50)).toEqual([])
    expect(generateStack(50, 10, 20)).toEqual([])
  })

  it('liest Listen mit Komma, Leerzeichen und Dezimalkomma', () => {
    expect(parseWeights('40, 50, 60, 70')).toEqual([40, 50, 60, 70])
    expect(parseWeights('40,50,60,70')).toEqual([40, 50, 60, 70])
    expect(parseWeights('10 20;30\n42,5')).toEqual([10, 20, 30, 42.5])
    expect(parseWeights('70, 40, 40, x, -5, 0')).toEqual([40, 70])
    expect(normalizeWeights([5, 1, 5])).toEqual([1, 5])
  })

  it('findet die nächsten Stufen', () => {
    const w = [40, 50, 60, 70]
    expect(stepUp(w, 50)).toBe(60)
    expect(stepUp(w, 55)).toBe(60)
    expect(stepUp(w, 50, 2)).toBe(70)
    expect(stepUp(w, 50, 5)).toBe(70)
    expect(stepUp(w, 70)).toBeUndefined()
    expect(stepDown(w, 50)).toBe(40)
    expect(stepDown(w, 40)).toBeUndefined()
    expect(typicalStep(w)).toBe(10)
    expect(typicalStep([5])).toBeUndefined()
  })
})

describe('Progression mit Gerät', () => {
  const p: ProgressionParams = { sets: 2, repMin: 8, repMax: 12, targetRir: 1, weightStep: 2.5, trigger: 'majority', weightSteps: [40, 50, 60, 70] }
  const done = (weight: number, reps: number) => [{ weight, reps }, { weight, reps }]

  it('springt auf die nächste echte Stufe statt +2,5 kg', () => {
    const s = suggestNext(done(50, 12), [], p)
    expect(s).toMatchObject({ type: 'weight_up', weight: 60 })
  })

  it('RIR ≥ 4: zwei Stufen weiter', () => {
    const s = suggestNext([{ weight: 50, reps: 12, rir: 4 }, { weight: 50, reps: 12, rir: 4 }], [], p)
    expect(s).toMatchObject({ type: 'weight_up', weight: 70 })
  })

  it('ganz oben im Stapel: Wiederholungen statt Gewicht steigern', () => {
    const s = suggestNext(done(70, 12), [], p)
    expect(s.type).toBe('reps_up')
    expect(s.weight).toBe(70)
  })

  it('Gewicht senken: nächste Stufe darunter', () => {
    const s = suggestNext(done(60, 5), done(60, 5), p)
    expect(s).toMatchObject({ type: 'weight_down', weight: 50 })
  })

  it('ohne Gerät bleibt es beim freien Schritt', () => {
    expect(suggestNext(done(50, 12), [], { ...p, weightSteps: undefined })).toMatchObject({ weight: 52.5 })
  })
})

import { effectiveWeights, parseAddOns } from './machines'

describe('Zusatzgewichte', () => {
  it('parst Stifte und lässt Duplikate zu', () => {
    expect(parseAddOns('2,5, 2,5')).toEqual([2.5, 2.5])
    expect(parseAddOns('2.5 5')).toEqual([2.5, 5])
    expect(parseAddOns('x')).toEqual([])
  })

  it('ergibt Zwischenstufen zwischen den Platten', () => {
    expect(effectiveWeights([10, 15, 20], [2.5, 2.5])).toEqual([10, 12.5, 15, 17.5, 20, 22.5, 25])
    expect(effectiveWeights([32, 39], [2.5, 2.5])).toEqual([32, 34.5, 37, 39, 41.5, 44])
    expect(effectiveWeights([10, 20], undefined)).toEqual([10, 20])
  })
})

describe('+/− am Gerät (stackMove)', () => {
  const stack = [5, 12, 19, 26]
  it('springt auf die nächste Stufe, auch von einem Zwischengewicht', () => {
    expect(stackMove(stack, 12, 1, 2.5)).toBe(19)
    expect(stackMove(stack, 12, -1, 2.5)).toBe(5)
    expect(stackMove(stack, 15, 1, 2.5)).toBe(19)
    expect(stackMove(stack, 15, -1, 2.5)).toBe(12)
  })
  it('an den Enden gibt es keine weitere Stufe', () => {
    expect(stackMove(stack, 26, 1, 2.5)).toBeUndefined()
    expect(stackMove(stack, 5, -1, 2.5)).toBeUndefined()
  })
  it('ohne Stufen: freier Schritt', () => {
    expect(stackMove(undefined, 20, 1, 2.5)).toBe(22.5)
    expect(stackMove([40], 20, -1, 2.5)).toBe(17.5)
  })
})

import { loadSteps } from './machines'

describe('Unterstützungs-Maschine (Dip/Klimmzug)', () => {
  const stack = [5, 12, 19, 26, 33, 40, 47, 54, 61, 68, 75, 82]
  it('bei Körpergewicht: negative Stufen plus 0 (ohne Unterstützung)', () => {
    const steps = loadSteps(stack, undefined, true)
    expect(steps.slice(0, 2)).toEqual([-82, -75])
    expect(steps.slice(-3)).toEqual([-12, -5, 0])
    expect(loadSteps(stack, undefined, false)).toEqual(stack)
    // Zusatzgewichte 2,5 + 5 ergeben Zwischenstufen
    expect(loadSteps(stack, [2.5, 5], true)).toContain(-14.5)
  })
  it('Progression: weniger Unterstützung, leichter = mehr Unterstützung, immer auf echten Stufen', () => {
    const p: ProgressionParams = { sets: 2, repMin: 6, repMax: 10, targetRir: 1, weightStep: 2.5, trigger: 'majority', weightSteps: loadSteps(stack, undefined, true), loadOffset: 80 }
    expect(suggestNext([{ weight: -26, reps: 10 }, { weight: -26, reps: 10 }], [], p)).toMatchObject({ type: 'weight_up', weight: -19 })
    expect(suggestNext([{ weight: -5, reps: 10 }, { weight: -5, reps: 10 }], [], p)).toMatchObject({ type: 'weight_up', weight: 0 })
    const below = [{ weight: -26, reps: 4 }, { weight: -26, reps: 4 }]
    expect(suggestNext(below, below, p)).toMatchObject({ type: 'weight_down', weight: -33 })
    // Altes Gewicht ohne Gerät (−20) wird auf die nächste Stufe gesetzt
    expect(suggestNext([{ weight: -20, reps: 8 }, { weight: -20, reps: 8 }], [], p)).toMatchObject({ type: 'reps_up', weight: -19 })
    expect(suggestNext([], [], { ...p, startWeight: -20 })).toMatchObject({ type: 'first', weight: -19 })
  })
})

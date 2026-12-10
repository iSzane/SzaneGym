import { describe, expect, it } from 'vitest'
import { bodyweightAt, effectiveLoad, loadKind, warmupTargets } from './load'
import { suggestNext, type ProgressionParams } from './progression'
import { formatLoad, formatSet } from '@/lib/format'
import { formatLastSets } from '@/features/workout/formatStats'

const p = (over: Partial<ProgressionParams> = {}): ProgressionParams => ({
  sets: 3,
  repMin: 6,
  repMax: 10,
  targetRir: 1,
  weightStep: 2.5,
  trigger: 'majority',
  ...over,
})
const sets = (w: number, ...reps: number[]) => reps.map((r) => ({ weight: w, reps: r }))

describe('Übungsart', () => {
  it('Körpergewicht, Halteübung, Gewicht', () => {
    expect(loadKind({ equipment: 'bodyweight', type: 'reps' })).toBe('bodyweight')
    expect(loadKind({ equipment: 'bodyweight', type: 'time' })).toBe('time')
    expect(loadKind({ equipment: 'barbell', type: 'weight_reps' })).toBe('weight')
  })

  it('bewegte Last: Körpergewicht + Zusatz bzw. − Unterstützung', () => {
    expect(effectiveLoad('bodyweight', -20, 80)).toBe(60)
    expect(effectiveLoad('bodyweight', 10, 80)).toBe(90)
    expect(effectiveLoad('bodyweight', undefined, 80)).toBe(80)
    // Ohne Körpergewicht zählt nur der Zusatz
    expect(effectiveLoad('bodyweight', -20, undefined)).toBe(0)
    expect(effectiveLoad('weight', 50, 80)).toBe(50)
    expect(effectiveLoad('time', 0, 80)).toBe(0)
  })

  it('Körpergewicht zum Zeitpunkt: letzter Eintrag davor, sonst der erste danach', () => {
    const entries = [
      { date: 100, weight: 80 },
      { date: 300, weight: 82 },
      { date: 200, weight: undefined },
    ]
    expect(bodyweightAt(entries, 250)).toBe(80)
    expect(bodyweightAt(entries, 300)).toBe(82)
    expect(bodyweightAt(entries, 50)).toBe(80)
    expect(bodyweightAt([], 50)).toBeUndefined()
  })
})

describe('Aufwärmsätze', () => {
  it('steigendes Gewicht, fallende Wdh.', () => {
    expect(warmupTargets(2, 100, 'weight', 2.5)).toEqual([
      { weight: 40, reps: 10 },
      { weight: 80, reps: 6 },
    ])
    expect(warmupTargets(1, 60, 'weight', 2.5)).toEqual([{ weight: 30, reps: 10 }])
    expect(warmupTargets(3, 100, 'weight', 5).map((t) => t.weight)).toEqual([40, 60, 80])
  })

  it('Körpergewicht: Unterstützung bleibt, kein Zusatzgewicht; Halteübung: keine', () => {
    expect(warmupTargets(1, -20, 'bodyweight', 2.5)).toEqual([{ weight: -20, reps: 10 }])
    expect(warmupTargets(1, 10, 'bodyweight', 2.5)).toEqual([{ weight: undefined, reps: 10 }])
    expect(warmupTargets(2, undefined, 'time', 2.5)).toEqual([])
  })
})

describe('Progression mit Körpergewicht und Zeit', () => {
  it('Unterstützte Klimmzüge: Maximum erreicht → weniger Unterstützung', () => {
    const s = suggestNext(sets(-20, 10, 10, 10), [], p({ loadOffset: 80 }))
    expect(s.type).toBe('weight_up')
    expect(s.weight).toBe(-17.5)
    expect(s.targetReps.every((r) => r >= 6 && r <= 10)).toBe(true)
  })

  it('Unterstützung: zweimal unter Minimum → mehr Unterstützung', () => {
    const s = suggestNext(sets(-20, 5, 4, 4), sets(-20, 5, 5, 4), p({ loadOffset: 80 }))
    expect(s.type).toBe('weight_down')
    expect(s.weight).toBe(-22.5)
  })

  it('Reines Körpergewicht: Wdh. über das Maximum hinaus', () => {
    const s = suggestNext(sets(0, 10, 10, 10), [], p({ loadOffset: 80 }))
    expect(s.type).toBe('reps_up')
    expect(s.targetReps).toEqual([11, 11, 11])
  })

  it('Halteübung steigert um 5 Sekunden', () => {
    const s = suggestNext(sets(0, 45, 40, 40), [], p({ repMin: 30, repMax: 60, weightStep: 0, repStep: 5 }))
    expect(s.type).toBe('reps_up')
    expect(s.targetReps).toEqual([50, 45, 45])
  })
})

describe('Anzeige', () => {
  it('KG, Zusatz, Unterstützung, Sekunden', () => {
    expect(formatLoad('bodyweight', 0, 'kg')).toBe('0 kg')
    expect(formatLoad('bodyweight', 10, 'kg')).toBe('+10 kg')
    expect(formatLoad('bodyweight', -20, 'kg')).toBe('−20 kg')
    expect(formatLoad('bodyweight', -20, 'kg', true)).toBe('−20 kg')
    expect(formatSet('time', undefined, 45, 'kg')).toBe('45 s')
    expect(formatLastSets(sets(-20, 8, 8), 'kg', 'bodyweight')).toBe('−20 kg × 8 · 8')
    expect(formatLastSets(sets(0, 45, 40), 'kg', 'time')).toBe('45 · 40 s')
  })
})

describe('Aufwärmen mit Eigengewicht des Geräts', () => {
  it('Prozente beziehen sich auf die bewegte Last inkl. Schlitten', () => {
    // Beinpresse: 100 kg aufgelegt + 53 kg Schlitten = 153 kg; 50 % = 76,5 kg → 23,5 kg Scheiben → auf 20er-Schritte: 20
    expect(warmupTargets(1, 100, 'weight', 20, undefined, 53)[0]!.weight).toBe(20)
    expect(warmupTargets(1, 100, 'weight', 20)[0]!.weight).toBe(60)
  })
  it('mit Gerät immer eine echte Stufe, auch wenn nur eine darunter liegt', () => {
    expect(warmupTargets(1, 12.5, 'weight', 2.5, [5, 12.5, 20])[0]!.weight).toBe(5)
  })
})

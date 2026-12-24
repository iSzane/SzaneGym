import { describe, expect, it } from 'vitest'
import { bodyweightAt, compareSets, effectiveLoad, loadKind, warmupPercent, warmupTargets } from './load'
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

describe('Vergleich mit dem letzten Training (Satz für Satz)', () => {
  const s = (...x: [number, number][]) => x.map(([weight, reps]) => ({ weight, reps }))
  const pct = (now: ({ weight: number; reps: number } | undefined)[], before: { weight: number; reps: number }[]) => {
    const r = compareSets('e1rm', 'weight', now, before)
    return r && Math.round(r.pct * 1000) / 10
  }
  it('Fortschritt in den hinteren Sätzen zählt, auch wenn der beste Satz gleich bleibt', () => {
    expect(pct(s([46, 10], [46, 10], [46, 9]), s([46, 10], [46, 8], [46, 8]))).toBe(2.6)
  })
  it('zusätzliche Sätze vom letzten Mal verfälschen nichts', () => {
    const last = s([80, 8], [80, 7], [80, 5], [82, 8])
    expect(pct(s([80, 8], [80, 7]), last)).toBe(0)
    expect(pct(s([80, 8], [80, 8]), last)).toBe(1.3)
    expect(pct(last, s([80, 8], [80, 7]))).toBe(0)
  })
  it('offene Sätze zählen nicht, jeder Satz wird mit seinem Gegenstück verglichen', () => {
    expect(pct([undefined, { weight: 80, reps: 7 }], s([80, 8], [80, 7]))).toBe(0)
    expect(pct([undefined, undefined], s([80, 8], [80, 7]))).toBeNull()
    expect(pct(s([80, 8]), [])).toBeNull()
  })
  it('Halteübung in Sekunden, Körpergewicht mit damaligem Gewicht', () => {
    expect(compareSets('seconds', 'time', s([0, 50], [0, 40]), s([0, 45], [0, 40]))).toMatchObject({ now: 45, before: 42.5 })
    expect(compareSets('e1rm', 'bodyweight', s([0, 10]), s([0, 10]), 82, 80)!.pct).toBeCloseTo(0.025)
  })
})

describe('Aufwärmsätze', () => {
  it('steigendes Gewicht, fallende Wdh.', () => {
    expect(warmupTargets(2, 100, 'weight', 2.5)).toEqual([
      { weight: 40, reps: 8 },
      { weight: 80, reps: 5 },
    ])
    expect(warmupTargets(1, 60, 'weight', 2.5)).toEqual([{ weight: 47.5, reps: 5 }])
    expect(warmupTargets(3, 100, 'weight', 5)).toEqual([
      { weight: 40, reps: 8 },
      { weight: 60, reps: 5 },
      { weight: 80, reps: 3 },
    ])
  })

  it('schlägt kein Gewicht doppelt vor, solange es genug Stufen gibt', () => {
    // Beinpresse einbeinig: 50 kg + 53 kg Schlitten – beide Wunschgewichte lägen sonst auf 20
    expect(warmupTargets(2, 50, 'weight', 2.5, [20, 40, 60], 53).map((t) => t.weight)).toEqual([20, 40])
    expect(warmupTargets(2, 7.5, 'weight', 2.5).map((t) => t.weight)).toEqual([2.5, 5])
    // Nur zwei Stufen für drei Sätze: doppelt, aber nie fallend
    expect(warmupTargets(3, 20, 'weight', 2.5, [5, 12.5, 20]).map((t) => t.weight)).toEqual([5, 12.5, 12.5])
    // Nichts Leichteres einstellbar
    expect(warmupTargets(2, 5, 'weight', 2.5, [5, 12.5]).map((t) => t.weight)).toEqual([5, 5])
  })

  it('bleibt bei jeder Anzahl steigend und unter dem Arbeitsgewicht', () => {
    for (const count of [1, 2, 3, 4, 5, 10])
      for (const step of [1.25, 2.5, 10])
        for (let work = step; work <= 200; work += step) {
          const ws = warmupTargets(count, work, 'weight', step).map((t) => t.weight!)
          expect(ws).toHaveLength(count)
          expect(ws.every((x, i) => x > 0 && (x < work || work === step) && (i === 0 || x >= ws[i - 1]!))).toBe(true)
          if (work / step > count) expect(new Set(ws).size).toBe(count)
        }
  })

  it('Anteil am Arbeitsgewicht inkl. Eigengewicht', () => {
    expect(warmupPercent(32, 41.5, 'weight')).toBe(77)
    expect(warmupPercent(30, 40, 'weight', 9)).toBe(80)
    expect(warmupPercent(undefined, 40, 'weight')).toBeUndefined()
    expect(warmupPercent(-20, -20, 'bodyweight')).toBeUndefined()
  })

  it('Körpergewicht: Unterstützung bleibt, kein Zusatzgewicht; Halteübung: keine', () => {
    expect(warmupTargets(1, -20, 'bodyweight', 2.5)).toEqual([{ weight: -20, reps: 5 }])
    expect(warmupTargets(1, 10, 'bodyweight', 2.5)).toEqual([{ weight: undefined, reps: 5 }])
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
    // Beinpresse: 100 kg aufgelegt + 53 kg Schlitten = 153 kg; 80 % = 122,4 kg → 69,4 kg Scheiben → auf 20er-Schritte: 60
    expect(warmupTargets(1, 100, 'weight', 20, undefined, 53)[0]!.weight).toBe(60)
    expect(warmupTargets(1, 100, 'weight', 20)[0]!.weight).toBe(80)
  })
  it('mit Gerät immer eine echte Stufe, auch wenn nur eine darunter liegt', () => {
    expect(warmupTargets(1, 12.5, 'weight', 2.5, [5, 12.5, 20])[0]!.weight).toBe(5)
  })
})

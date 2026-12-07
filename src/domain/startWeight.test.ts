import { describe, expect, it } from 'vitest'
import { estimateStartWeight, type StartSource, type StartTarget } from './startWeight'

const target: StartTarget = { equipment: 'machine', category: 'compound', primaryMuscle: 'chest', repMax: 12, targetRir: 1, weightStep: 2.5 }
const bench: StartSource = { equipment: 'barbell', category: 'compound', primaryMuscle: 'chest', e1rm: 100 }

describe('estimateStartWeight', () => {
  it('ohne ähnliche Übung kein Vorschlag', () => {
    expect(estimateStartWeight(target, [])).toBeUndefined()
    expect(estimateStartWeight(target, [{ ...bench, primaryMuscle: 'quads' }])).toBeUndefined()
  })

  it('rechnet vorsichtig von Langhantel auf Maschine um und rundet auf den Gewichtsschritt', () => {
    const w = estimateStartWeight(target, [bench])!
    expect(w).toBeGreaterThan(0)
    expect(w).toBeLessThan(100 * 0.9)
    expect(w % 2.5).toBeCloseTo(0, 5)
  })

  it('Isolationsübung startet leichter als Grundübung', () => {
    const iso = estimateStartWeight({ ...target, category: 'isolation', equipment: 'cable' }, [bench])!
    const compound = estimateStartWeight(target, [bench])!
    expect(iso).toBeLessThan(compound)
  })

  it('nimmt den Median mehrerer Quellen', () => {
    const w = estimateStartWeight(target, [bench, { ...bench, e1rm: 80 }, { ...bench, e1rm: 400 }])!
    expect(w).toBe(estimateStartWeight(target, [bench])!)
  })
})

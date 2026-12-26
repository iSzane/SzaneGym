import { describe, expect, it } from 'vitest'
import { displayStep } from './format'
import { weightStepOptions } from './weightSteps'

const selected = (kg: number, unit: 'kg' | 'lbs') => weightStepOptions(kg, unit).filter((o) => o.selected).map((o) => o.label)

describe('Auswahl Gewichtsschritt', () => {
  it('bietet auch 4, 10 und 20 kg an und markiert den aktuellen Wert', () => {
    expect(selected(10, 'kg')).toEqual(['10 kg'])
    expect(selected(20, 'kg')).toEqual(['20 kg'])
    expect(selected(4, 'kg')).toEqual(['4 kg'])
  })
  it('ein eigener Wert steht mit in der Liste', () => {
    expect(weightStepOptions(7.5, 'kg').map((o) => o.kg)).toEqual([1, 1.25, 2, 2.5, 4, 5, 7.5, 10, 20])
    expect(selected(7.5, 'kg')).toEqual(['7,5 kg'])
  })
  it('in lbs: runde Schritte, gespeichert in kg, und jede Auswahl bleibt nach dem Speichern markiert', () => {
    expect(selected(2.5, 'lbs')).toEqual(['5 lbs'])
    for (const o of weightStepOptions(2.5, 'lbs')) {
      expect(selected(o.kg, 'lbs')).toEqual([o.label])
      expect(`${displayStep(o.kg, 'lbs').toLocaleString('de-DE')} lbs`).toBe(o.label)
    }
  })
})

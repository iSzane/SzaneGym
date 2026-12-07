import { describe, expect, it } from 'vitest'
import { displayStep } from './format'

describe('Gewichtsschritt in der Anzeige', () => {
  it('kg bleibt, lbs wird auf runde Schritte gerundet', () => {
    expect(displayStep(2.5, 'kg')).toBe(2.5)
    expect(displayStep(0.25, 'kg')).toBe(0.5)
    expect(displayStep(2.5, 'lbs')).toBe(5)
    expect(displayStep(1.25, 'lbs')).toBe(2.5)
    expect(displayStep(5, 'lbs')).toBe(10)
    expect(displayStep(0.25, 'lbs')).toBe(1)
  })
})

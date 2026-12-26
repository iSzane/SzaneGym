import { describe, expect, it } from 'vitest'
import { setTones } from './setCompare'

const before = { weight: 80, reps: 8 }

describe('Farben eines Satzes', () => {
  it('Gewicht geändert: nur das Gewicht wird gefärbt, weniger Wdh. sind dann keine Verschlechterung', () => {
    expect(setTones('weight', { weight: 82.5, reps: 6 }, before, 8)).toEqual({ weight: 'text-success', reps: '' })
    expect(setTones('weight', { weight: 77.5, reps: 12 }, before, 8)).toEqual({ weight: 'text-danger', reps: '' })
  })
  it('gleiches Gewicht: die Wdh. entscheiden, Gleichstand bleibt neutral', () => {
    expect(setTones('weight', { weight: 80, reps: 9 }, before, 8).reps).toBe('text-success')
    expect(setTones('weight', { weight: 80, reps: 7 }, before, 6).reps).toBe('text-danger')
    expect(setTones('weight', { weight: 80, reps: 8 }, before, 10)).toEqual({ weight: '', reps: '' })
  })
  it('ohne früheren Satz zählt das Ziel, ohne Ziel gibt es keine Farbe', () => {
    expect(setTones('weight', { weight: 80, reps: 8 }, undefined, 8).reps).toBe('text-success')
    expect(setTones('weight', { weight: 80, reps: 7 }, undefined, 8).reps).toBe('text-warn')
    expect(setTones('weight', { weight: 80, reps: 7 }, undefined, undefined).reps).toBe('')
  })
  it('Halteübung: nur die Sekunden', () => {
    expect(setTones('time', { weight: undefined, reps: 50 }, { weight: 0, reps: 45 }, 60)).toEqual({ weight: '', reps: 'text-success' })
  })
})

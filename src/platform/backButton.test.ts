import { describe, expect, it } from 'vitest'
import { fallbackParent } from './backButton'

describe('Zurück-Ziel ohne Verlauf', () => {
  it('führt zur übergeordneten Seite', () => {
    expect(fallbackParent('/')).toBeNull()
    expect(fallbackParent('/plans')).toBe('/')
    expect(fallbackParent('/progress')).toBe('/')
    expect(fallbackParent('/history')).toBe('/')
    expect(fallbackParent('/settings')).toBe('/')
    expect(fallbackParent('/plans/p1')).toBe('/plans')
    expect(fallbackParent('/plans/p1/days/d1')).toBe('/plans/p1')
    expect(fallbackParent('/plans/p1/days/d1/add')).toBe('/plans/p1/days/d1')
    expect(fallbackParent('/exercises/e1/edit')).toBe('/exercises')
    expect(fallbackParent('/history/w1')).toBe('/history')
    expect(fallbackParent('/workout/add')).toBe('/workout')
    expect(fallbackParent('/exercises/new')).toBe('/exercises')
  })
})

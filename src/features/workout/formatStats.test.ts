import { describe, expect, it } from 'vitest'
import { relativeDayLong } from '@/db/stats'
import { formatLastSets } from './formatStats'

const s = (weight: number, ...reps: number[]) => reps.map((r) => ({ weight, reps: r }))

describe('formatLastSets', () => {
  it('gleiches Gewicht, wechselndes Gewicht, Körpergewicht', () => {
    expect(formatLastSets(s(45, 8, 8, 6), 'kg')).toBe('45 kg × 8 · 8 · 6')
    expect(formatLastSets([...s(45, 8), ...s(47.5, 6)], 'kg')).toBe('45 × 8 · 47,5 × 6')
    expect(formatLastSets(s(0, 12, 10), 'kg')).toBe('12 · 10 Wdh.')
    expect(formatLastSets([], 'kg')).toBe('')
  })
})

describe('relativeDayLong', () => {
  const now = new Date(2026, 11, 7, 12).getTime()
  const ago = (d: number) => now - d * 86_400_000
  it('Tage, Wochen, Monate', () => {
    expect([0, 1, 5, 14, 21, 45, 90].map((d) => relativeDayLong(ago(d), now))).toEqual([
      'heute',
      'gestern',
      'vor 5 Tagen',
      'vor 2 Wochen',
      'vor 3 Wochen',
      'vor 6 Wochen',
      'vor 3 Monaten',
    ])
  })
})

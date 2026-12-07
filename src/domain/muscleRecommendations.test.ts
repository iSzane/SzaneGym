import { describe, expect, it } from 'vitest'
import type { Exercise, Muscle } from '@/db/types'
import { recommendMuscles } from './muscleRecommendations'

const ex = (id: string, name: string, primaryMuscle: Muscle, extra: Partial<Exercise> = {}): Exercise => ({
  id, key: id, name, primaryMuscle, secondaryMuscles: [], equipment: 'machine', category: 'isolation', type: 'weight_reps',
  isRecommended: false, isCustom: false, cue: '', defaultWeightStep: 2.5, ...extra,
})

const base = {
  planName: 'OK / UK',
  days: [{ name: 'A Tag', sets: 20 }, { name: 'UK', sets: 14 }],
  exercises: [ex('a', 'Wadenheben', 'calves'), ex('b', 'Wadenheben sitzend', 'calves', { isRecommended: true }), ex('c', 'Kniebeuge', 'quads')],
  planExerciseIds: new Set<string>(['c']),
}
const m = (e: [Muscle, number][]) => new Map<Muscle, number>(e)

describe('recommendMuscles', () => {
  it('empfiehlt mehr Sätze bei zu wenig Plan-Volumen, mit Übungen und leichtestem Tag', () => {
    const r = recommendMuscles({ ...base, planned: m([['calves', 4]]), actual: m([['calves', 4]]) })
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ muscle: 'calves', kind: 'add', tone: 'low' })
    expect(r[0]!.suggestions).toEqual(['Wadenheben sitzend', 'Wadenheben'])
    expect(r[0]!.explanation.join(' ')).toContain('UK')
  })

  it('warnt vor zu viel Volumen', () => {
    const r = recommendMuscles({ ...base, planned: m([['quads', 24]]), actual: m([['quads', 24]]) })
    expect(r[0]).toMatchObject({ kind: 'reduce', tone: 'high' })
  })

  it('meldet Abweichung zwischen Plan und Realität', () => {
    const r = recommendMuscles({ ...base, planned: m([['quads', 12]]), actual: m([['quads', 6]]) })
    expect(r[0]).toMatchObject({ kind: 'consistency', tone: 'warn' })
  })

  it('liefert nichts, wenn alles im Zielbereich liegt', () => {
    expect(recommendMuscles({ ...base, planned: m([['quads', 14]]), actual: m([['quads', 13]]) })).toEqual([])
  })

  it('sortiert die größte Lücke zuerst', () => {
    const r = recommendMuscles({ ...base, planned: m([['calves', 8], ['quads', 0]]), actual: m([]) })
    expect(r.map((x) => x.muscle)).toEqual(['quads', 'calves'])
  })
})

import { recommendProgression } from './muscleRecommendations'

describe('recommendProgression', () => {
  const item = (name: string, lastReps: number[]) => ({ exerciseId: name, name, muscle: 'chest' as Muscle, lastReps, weightStep: 2.5 })

  it('unter 12 Wdh. → mehr Wiederholungen, ab 12 → mehr Gewicht', () => {
    const tips = recommendProgression([item('A', [10, 9, 8]), item('B', [12, 12]), item('C', [14, 12])])
    expect(tips.map((t) => [t.name, t.kind])).toEqual([['C', 'weight'], ['B', 'weight'], ['A', 'reps']])
  })

  it('überspringt Übungen ohne Historie', () => {
    expect(recommendProgression([item('A', [])])).toEqual([])
  })
})

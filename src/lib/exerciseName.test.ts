import { describe, expect, it } from 'vitest'
import { BUILTIN_EXERCISES } from '@/db/seed/exercises'
import type { Equipment } from '@/db/types'
import { exerciseParts } from './exerciseName'

describe('Titel und Ausführung', () => {
  it.each<[string, Equipment, string, string]>([
    ['Schulterdrücken (Maschine)', 'machine', 'Schulterdrücken', 'Maschine'],
    ['Latzug (eng, neutraler Griff)', 'cable', 'Latzug', 'Kabel · eng, neutraler Griff'],
    ['Rudern am Kabel (eng)', 'cable', 'Rudern', 'Kabel · eng'],
    ['Hyperextensions Kurzhanteln', 'machine', 'Hyperextensions', 'Kurzhantel'],
    ['Abduktoren-Maschine', 'machine', 'Abduktoren', 'Maschine'],
    ['Kabel-Flys', 'cable', 'Flys', 'Kabel'],
    ['Langhantelrudern', 'barbell', 'Rudern', 'Langhantel'],
    ['Einarmiger Kabelzug', 'cable', 'Einarmiger Kabelzug', 'Kabel'],
    ['Wadenheben an der Beinpresse', 'machine', 'Wadenheben an der Beinpresse', 'Maschine'],
    ['Klimmzüge', 'bodyweight', 'Klimmzüge', 'Körpergewicht'],
    ['Kabelzug Rudern', 'cable', 'Kabelzug Rudern', 'Kabel'],
  ])('%s', (name, equipment, title, sub) => {
    expect(exerciseParts({ name, equipment })).toEqual({ title, sub })
  })
  it('jede eingebaute Übung bleibt mit Titel und Ausführung eindeutig', () => {
    const seen = BUILTIN_EXERCISES.map((e) => Object.values(exerciseParts(e)).join('|'))
    expect(seen.filter((x, i) => seen.indexOf(x) !== i)).toEqual([])
  })
})

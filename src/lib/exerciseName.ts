import type { Equipment } from '@/db/types'
import { EQUIPMENT_LABELS } from './labels'

/** So kurz wie möglich, weil es unter dem Titel steht */
const LABEL: Record<Equipment, string> = { ...EQUIPMENT_LABELS, cable: 'Kabel' }

/** Schreibweisen der Ausführung in Übungsnamen */
const WORDS: [RegExp, Equipment][] = [
  [/^maschine$/i, 'machine'],
  [/^(kabel|kabelzug)$/i, 'cable'],
  [/^kurzhanteln?$/i, 'dumbbell'],
  [/^langhantel$/i, 'barbell'],
  [/^sz-stange$/i, 'ez_bar'],
  [/^multipresse$/i, 'smith'],
  [/^körpergewicht$/i, 'bodyweight'],
]
const equipmentOf = (word: string) => WORDS.find(([re]) => re.test(word.trim()))?.[1]

/**
 * Übungsname für die Anzeige: schlanker Titel und die Ausführung als Untertitel
 * („Schulterdrücken (Maschine)“ → „Schulterdrücken“ / „Maschine“, „Latzug (eng)“ → „Latzug“ / „Kabel · eng“).
 * Gespeichert, geteilt, gesucht und exportiert wird immer der volle Name.
 */
export function exerciseParts(exercise: { name: string; equipment?: Equipment } | undefined): { title: string; sub: string } {
  if (!exercise) return { title: 'Übung', sub: '' }
  let title = exercise.name.trim()
  let equipment = exercise.equipment
  let detail = ''
  const take = (rest: string, found: Equipment | undefined) => {
    if (!found || rest.trim().length < 3) return false
    title = rest.trim()
    equipment = found
    return true
  }
  const paren = title.match(/^(.+?)\s*\(([^()]+)\)$/)
  if (paren) {
    title = paren[1]!
    const inside = equipmentOf(paren[2]!)
    if (inside) equipment = inside
    else detail = paren[2]!.trim()
  }
  // „Rudern am Kabel“, „Hyperextensions Kurzhanteln“, „Abduktoren-Maschine“
  const tail = title.match(/^(.+?)(?:\s+am\s+|\s+|-)(\S+)$/)
  // „Einarmiger Kabelzug“ ist selbst der Name der Übung
  if (!tail || /^kabelzug$/i.test(tail[2]!) || !take(tail[1]!, equipmentOf(tail[2]!))) {
    // „Kabel-Flys“, „Langhantelrudern“
    const head = title.match(/^(Kabel(?=-)|Langhantel|Kurzhantel)[-\s]?(\S.*)$/i)
    if (head && take(head[2]!, equipmentOf(head[1]!))) title = title[0]!.toUpperCase() + title.slice(1)
  }
  return { title, sub: [equipment ? LABEL[equipment] : '', detail].filter(Boolean).join(' · ') }
}

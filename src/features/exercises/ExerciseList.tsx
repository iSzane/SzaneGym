import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Search, Star, UserRound } from 'lucide-react'
import { useMemo, useState } from 'react'
import { db } from '@/db/db'
import { useSettings } from '@/db/settings'
import { exerciseOverviews } from '@/db/stats'
import { MUSCLES, type Exercise, type Muscle } from '@/db/types'
import { formatSet } from '@/lib/format'
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '@/lib/labels'
import { ExerciseDetailSheet } from './ExerciseDetailSheet'

interface Props {
  /** Auswahlmodus: Tap fügt die Übung hinzu */
  onPick?: (exercise: Exercise) => void
  /** IDs, die bereits im Tag sind (werden markiert) */
  alreadyAdded?: Set<string>
  /** Vorauswahl des Muskel-Filters (z. B. beim Tauschen: derselbe Hauptmuskel) */
  initialMuscle?: Muscle
}

export function ExerciseList({ onPick, alreadyAdded, initialMuscle }: Props) {
  const [query, setQuery] = useState('')
  const [muscle, setMuscle] = useState<Muscle | null>(initialMuscle ?? null)
  // Die Vorauswahl kommt erst, wenn die alte Übung geladen ist
  const [appliedInitial, setAppliedInitial] = useState(!!initialMuscle)
  if (initialMuscle && !appliedInitial) {
    setAppliedInitial(true)
    setMuscle(initialMuscle)
  }
  const [onlyRecommended, setOnlyRecommended] = useState(false)
  const [detail, setDetail] = useState<Exercise | null>(null)
  const settings = useSettings()
  const unit = settings?.unit ?? 'kg'
  const exercises = useLiveQuery(() => db.exercises.orderBy('name').toArray(), [])
  // Zuletzt benutztes Gewicht je Übung
  const lastById = useLiveQuery(async () => new Map((await exerciseOverviews()).map((o) => [o.exerciseId, o])), [])

  const filtered = useMemo(() => {
    // Jedes Suchwort muss irgendwo vorkommen (Name, Muskel, Equipment) – „seitheben maschine“ findet „Seitheben (Maschine)“
    const words = query.toLowerCase().split(/[\s()]+/).filter(Boolean)
    return (exercises ?? []).filter((e) => {
      if (e.archivedAt || (muscle && e.primaryMuscle !== muscle) || (onlyRecommended && !e.isRecommended)) return false
      const haystack = `${e.name} ${MUSCLE_LABELS[e.primaryMuscle]} ${EQUIPMENT_LABELS[e.equipment]}`.toLowerCase()
      return words.every((w) => haystack.includes(w))
    })
  }, [exercises, query, muscle, onlyRecommended])

  return (
    <>
      <label className="mb-3 flex h-12 items-center gap-2 rounded-xl bg-surface px-3">
        <Search className="size-5 text-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Übung suchen"
          className="h-full flex-1 bg-transparent text-base outline-none placeholder:text-muted"
        />
      </label>

      <div className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1">
        <Chip active={onlyRecommended} onClick={() => setOnlyRecommended(!onlyRecommended)}>
          ⭐ Empfohlen
        </Chip>
        <Chip active={muscle === null} onClick={() => setMuscle(null)}>
          Alle
        </Chip>
        {MUSCLES.map((m) => (
          <Chip key={m} active={muscle === m} onClick={() => setMuscle(muscle === m ? null : m)}>
            {MUSCLE_LABELS[m]}
          </Chip>
        ))}
      </div>

      <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-surface">
        {filtered.map((e) => {
          const content = (
            <>
              <div className="flex items-center gap-2">
                <span className="flex-1 font-medium">{e.name}</span>
                {e.isCustom && <UserRound className="size-4 text-muted" aria-label="Eigene Übung" />}
                {e.isRecommended && <Star className="size-4 fill-accent text-accent" aria-label="Empfohlen" />}
                {onPick && (
                  <span className="flex size-9 items-center justify-center rounded-full bg-accent/15 text-accent">
                    <Plus className="size-5" />
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-sm text-muted">
                {MUSCLE_LABELS[e.primaryMuscle]} · {EQUIPMENT_LABELS[e.equipment]}
                {lastById?.get(e.id) && (
                  <span className="tabular-nums">
                    {' · '}Zuletzt {formatSet(lastById.get(e.id)!.kind, lastById.get(e.id)!.last.weight, lastById.get(e.id)!.last.reps, unit)}
                  </span>
                )}
                {alreadyAdded?.has(e.id) && <span className="text-accent"> · bereits dabei</span>}
              </div>
              {e.cue && <p className="mt-1 text-sm text-muted/80">{e.cue}</p>}
            </>
          )
          return (
            <li key={e.id}>
              {onPick ? (
                <button onClick={() => onPick(e)} className="w-full p-4 text-left active:bg-surface-2">
                  {content}
                </button>
              ) : (
                <button onClick={() => setDetail(e)} className="w-full p-4 text-left active:bg-surface-2">
                  {content}
                </button>
              )}
            </li>
          )
        })}
        {exercises && filtered.length === 0 && <li className="p-6 text-center text-muted">Keine Übung gefunden.</li>}
      </ul>
      <ExerciseDetailSheet exercise={detail} onClose={() => setDetail(null)} />
    </>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: string }) {
  return (
    <button
      onClick={onClick}
      className={`h-9 shrink-0 rounded-full px-4 text-sm font-medium ${active ? 'bg-accent text-bg' : 'bg-surface text-muted'}`}
    >
      {children}
    </button>
  )
}

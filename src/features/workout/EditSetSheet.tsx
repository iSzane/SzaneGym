import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { Stepper } from '@/components/ui/Stepper'
import { toast, toastUndo } from '@/components/ui/Toast'
import type { WorkoutExercise, WorkoutSet } from '@/db/types'
import { addFinishedSet, deleteFinishedSet, restoreFinishedSet, updateFinishedSet } from '@/db/workouts'
import { minWeight, type LoadKind } from '@/domain/load'
import { displayStep, displayToKg, kgToDisplay } from '@/lib/format'

export interface Editing {
  /** Fehlt beim Nachtragen eines neuen Satzes */
  set?: WorkoutSet
  we: WorkoutExercise
  name: string
  kind: LoadKind
  /** Letzter Satz der Übung – Vorbelegung beim Nachtragen */
  last?: WorkoutSet
}

/** Satz eines abgeschlossenen Trainings korrigieren, nachtragen oder löschen */
export function EditSetSheet({ editing, unit, showRir, onClose, onDeletedWorkout }: { editing: Editing | null; unit: 'kg' | 'lbs'; showRir: boolean; onClose: () => void; onDeletedWorkout: () => void }) {
  const set = editing?.set
  const adding = !!editing && !set
  const base = set ?? editing?.last
  const [weight, setWeight] = useState(base?.actualWeight ?? 0)
  const [reps, setReps] = useState(base?.actualReps ?? 0)
  const [rir, setRir] = useState<number | undefined>(set?.rir)
  const step = displayStep(editing?.we.weightStep || 2.5, unit)
  const kind = editing?.kind ?? 'weight'

  return (
    <Sheet open={!!editing} onClose={onClose} title={adding ? `Satz nachtragen · ${editing?.name}` : (editing?.name ?? 'Satz')}>
      <div className="space-y-3">
        {kind !== 'time' && (
          <div className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
            <span className="text-sm font-medium">{kind === 'bodyweight' ? `Zusatz ± (${unit})` : `Gewicht (${unit})`}</span>
            <Stepper
              label="Gewicht"
              value={kgToDisplay(weight, unit)}
              step={step}
              min={kgToDisplay(minWeight(kind), unit)}
              max={1000}
              decimal
              stack={kind === 'weight' ? editing?.we.weightSteps?.map((w) => kgToDisplay(w, unit)) : undefined}
              onChange={(v) => setWeight(displayToKg(v, unit))}
            />
          </div>
        )}
        <div className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
          <span className="text-sm font-medium">{kind === 'time' ? 'Sekunden' : 'Wiederholungen'}</span>
          <Stepper label={kind === 'time' ? 'Sekunden' : 'Wiederholungen'} value={reps} step={kind === 'time' ? 5 : 1} min={0} max={kind === 'time' ? 3600 : 100} onChange={setReps} />
        </div>
        {/* Wie im Training nur bei eingeschalteter RIR-Eingabe – oder wenn schon ein Wert da ist */}
        {(showRir || set?.rir != null) && set?.setType !== 'warmup' && (
          <div className="flex items-center gap-1.5">
            <span className="w-12 pl-1 text-[11px] font-bold tracking-wider text-muted">RIR</span>
            {[0, 1, 2, 3].map((v) => (
              <button
                key={v}
                onClick={() => setRir(rir === v ? undefined : v)}
                className={`h-11 flex-1 rounded-xl text-sm font-bold ${rir === v ? 'bg-text text-bg' : 'bg-surface-2 text-muted'}`}
              >
                {v === 3 ? '3+' : v}
              </button>
            ))}
          </div>
        )}
        <button
          onClick={async () => {
            const input = { weight: kind === 'time' ? undefined : weight, reps, rir }
            if (editing && !set) {
              await addFinishedSet(editing.we.id, input)
              toast('Satz nachgetragen')
            } else if (set) {
              await updateFinishedSet(set.id, input)
              toast('Satz korrigiert')
            }
            onClose()
          }}
          className="h-14 w-full rounded-2xl bg-accent text-base font-bold text-bg"
        >
          Speichern
        </button>
        {!adding && <button
          onClick={async () => {
            if (!set) return
            const deleted = await deleteFinishedSet(set.id)
            onClose()
            if (!deleted) return
            toastUndo(deleted.workout ? 'Letzter Satz gelöscht – Training entfernt' : 'Satz gelöscht', () => restoreFinishedSet(deleted))
            if (deleted.workout) onDeletedWorkout()
          }}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-warn"
        >
          <Trash2 className="size-4" /> Satz löschen
        </button>}
      </div>
    </Sheet>
  )
}

import { Cog, Flame, NotebookPen, Plus, Repeat, SkipForward, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Sheet, SheetAction } from '@/components/ui/Sheet'
import { addSet, addWarmupSet, removeSet, removeWorkoutExercise } from '@/db/workouts'
import { hasSeat } from '@/db/seatHeight'
import { exerciseParts } from '@/lib/exerciseName'
import type { Row } from './workoutRow'

/** Drei-Punkte-Menü einer Übung im laufenden Training */
export function ExerciseMenu({
  row: { we, exercise, sets },
  open,
  onClose,
  onNote,
  onMachine,
  onSkip,
  onRemoved,
}: {
  row: Row
  open: boolean
  onClose: () => void
  onNote: () => void
  onMachine: () => void
  onSkip: () => void
  onRemoved: () => void
}) {
  const navigate = useNavigate()
  const untouched = sets.every((s) => !s.completedAt)
  return (
    <Sheet open={open} onClose={onClose} title={exerciseParts(exercise).title} subtitle={exerciseParts(exercise).sub}>
      <SheetAction
        icon={NotebookPen}
        iconClassName="text-suggest"
        label={we.note ? 'Notiz bearbeiten' : 'Notiz hinzufügen'}
        onClick={() => {
          onClose()
          onNote()
        }}
      />
      {(we.machineId || hasSeat(exercise)) && (
        <SheetAction
          icon={Cog}
          label={we.machineId ? 'Gerät & Sitzhöhe' : 'Sitzhöhe'}
          onClick={() => {
            onClose()
            onMachine()
          }}
        />
      )}
      <SheetAction
        icon={Plus}
        iconClassName="text-accent"
        label="Satz hinzufügen"
        onClick={() => {
          onClose()
          void addSet(we.id)
        }}
      />
      {sets.some((s) => !s.completedAt && s.setType !== 'warmup') && (
        <SheetAction
          icon={Trash2}
          iconClassName="text-danger"
          label="Satz entfernen"
          onClick={() => {
            onClose()
            const left = sets.filter((s) => !s.completedAt && s.setType !== 'warmup')
            void removeSet(left[left.length - 1]!.id)
          }}
        />
      )}
      <SheetAction
        icon={Flame}
        iconClassName="text-accent"
        label="Aufwärmsatz hinzufügen"
        onClick={() => {
          onClose()
          void addWarmupSet(we.id)
        }}
      />
      {sets.some((s) => !s.completedAt && s.setType === 'warmup') && (
        <SheetAction
          icon={Trash2}
          iconClassName="text-danger"
          label="Aufwärmsatz entfernen"
          onClick={() => {
            onClose()
            const left = sets.filter((s) => !s.completedAt && s.setType === 'warmup')
            void removeSet(left[left.length - 1]!.id)
          }}
        />
      )}
      {untouched && (
        <SheetAction
          icon={Repeat}
          iconClassName="text-suggest"
          label="Übung tauschen"
          onClick={() => {
            onClose()
            navigate(`/workout/add?swap=${we.id}`)
          }}
        />
      )}
      <SheetAction
        icon={SkipForward}
        iconClassName="text-warn"
        label="Übung überspringen"
        onClick={() => {
          onClose()
          onSkip()
        }}
      />
      {untouched && (
        <SheetAction
          icon={Trash2}
          label="Übung entfernen"
          danger
          onClick={() => {
            onClose()
            void removeWorkoutExercise(we.id).then(onRemoved)
          }}
        />
      )}
      {exercise?.cue && <p className="mt-3 px-2 text-sm text-muted">💡 {exercise.cue}</p>}
    </Sheet>
  )
}

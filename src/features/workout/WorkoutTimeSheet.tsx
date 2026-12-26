import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { Stepper } from '@/components/ui/Stepper'
import { toast } from '@/components/ui/Toast'
import type { Workout } from '@/db/types'
import { MAX_WORKOUT_MIN, updateWorkoutTime } from '@/db/workouts'
import { formatClock, isoDay } from '@/lib/date'

/** Datum, Beginn und Dauer eines abgeschlossenen Trainings korrigieren (z. B. vergessen zu beenden) */
export function WorkoutTimeSheet({ workout, open, onClose }: { workout: Workout; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} title="Datum und Dauer">
      {open && <Form workout={workout} onClose={onClose} />}
    </Sheet>
  )
}

const clock = (at: number) => new Date(at).toTimeString().slice(0, 5)

function Form({ workout, onClose }: { workout: Workout; onClose: () => void }) {
  const originalMinutes = Math.max(1, Math.round(((workout.endedAt ?? workout.startedAt) - workout.startedAt) / 60_000))
  const [day, setDay] = useState(isoDay(workout.startedAt))
  const [time, setTime] = useState(clock(workout.startedAt))
  const [minutes, setMinutes] = useState(originalMinutes)
  const [error, setError] = useState<string | null>(null)

  // Unverändertes bleibt sekundengenau, damit sich beim Speichern nichts unbemerkt verschiebt
  const sameStart = day === isoDay(workout.startedAt) && time === clock(workout.startedAt)
  const start = sameStart ? workout.startedAt : new Date(`${day}T${time}`).getTime()
  const end = minutes === originalMinutes && workout.endedAt ? start + (workout.endedAt - workout.startedAt) : start + minutes * 60_000

  const save = async () => {
    try {
      await updateWorkoutTime(workout.id, start, end)
      toast('Datum und Dauer geändert')
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Speichern fehlgeschlagen')
    }
  }

  const row = 'flex min-h-14 items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-1.5'
  const input = 'h-11 rounded-lg bg-surface px-3 text-base font-semibold outline-none [color-scheme:dark]'
  return (
    <form
      noValidate
      className="space-y-2.5"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <label className={row}>
        <span className="text-sm font-medium">Datum</span>
        <input type="date" value={day} max={isoDay(Date.now())} onChange={(e) => e.target.value && setDay(e.target.value)} className={input} />
      </label>
      <label className={row}>
        <span className="text-sm font-medium">Beginn</span>
        <input type="time" value={time} onChange={(e) => e.target.value && setTime(e.target.value)} className={input} />
      </label>
      <div className={row}>
        <span className="text-sm font-medium">Dauer (min)</span>
        <Stepper label="Dauer in Minuten" value={minutes} step={5} min={1} max={MAX_WORKOUT_MIN} onChange={setMinutes} />
      </div>
      <p className="px-1 text-sm text-muted">Ende: {Number.isFinite(end) ? `${formatClock(end)} Uhr` : '–'}</p>
      {error && (
        <p role="alert" className="px-1 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <button type="submit" className="h-14 w-full rounded-2xl bg-accent text-base font-bold text-bg">
        Speichern
      </button>
    </form>
  )
}

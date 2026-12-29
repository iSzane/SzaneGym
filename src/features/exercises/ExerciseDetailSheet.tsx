import { useLiveQuery } from 'dexie-react-hooks'
import { Pencil, Star, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ConfirmSheet, Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { deleteCustomExercise, exerciseUsage, isStarred } from '@/db/exercises'
import { useSettings } from '@/db/settings'
import { exerciseSeries } from '@/db/stats'
import type { Exercise } from '@/db/types'
import { formatNumber, formatSet, kgToDisplay } from '@/lib/format'
import { exerciseParts } from '@/lib/exerciseName'
import { MUSCLE_LABELS } from '@/lib/labels'
import { RecentSessions } from '@/features/workout/RecentSessions'

/** Details einer Übung aus der Bibliothek; eigene Übungen lassen sich hier bearbeiten und löschen. */
export function ExerciseDetailSheet({ exercise, onClose }: { exercise: Exercise | null; onClose: () => void }) {
  const navigate = useNavigate()
  const settings = useSettings()
  const unit = settings?.unit ?? 'kg'
  const [deleteOpen, setDeleteOpen] = useState(false)

  const info = useLiveQuery(
    async () => (exercise ? { series: await exerciseSeries(exercise.id), usage: await exerciseUsage(exercise.id) } : null),
    [exercise?.id],
  )

  const w = (kg: number) => `${formatNumber(Math.round(kgToDisplay(kg, unit) * 10) / 10)} ${unit}`
  const series = info?.series.points ?? []
  const kind = info?.series.kind ?? 'weight'
  const metric = info?.series.metric ?? 'e1rm'
  const last = series[series.length - 1]
  const best = series.reduce<(typeof series)[number] | undefined>((a, b) => (!a || b.e1rm > a.e1rm ? b : a), undefined)
  const usage = info?.usage

  return (
    <>
      <Sheet open={!!exercise && !deleteOpen} onClose={onClose} title={exerciseParts(exercise ?? undefined).title} subtitle={exerciseParts(exercise ?? undefined).sub}>
        {exercise && (
          <div className="space-y-4">
            <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted">
              {isStarred(exercise, settings?.starOverrides) && <Star className="size-4 fill-accent text-accent" aria-label="Favorit" />}
              {MUSCLE_LABELS[exercise.primaryMuscle]}
              {exercise.secondaryMuscles.length > 0 && ` (+ ${exercise.secondaryMuscles.map((m) => MUSCLE_LABELS[m]).join(', ')})`} ·{' '}
              {exercise.category === 'compound' ? 'Grundübung' : 'Isolationsübung'}
            </p>
            {exercise.cue && <p className="text-sm">{exercise.cue}</p>}

            <div className="grid grid-cols-2 gap-2 tabular-nums">
              <Tile
                label="Zuletzt"
                value={last ? formatSet(kind, last.weight, last.reps, unit) : '–'}
                hint={last ? new Date(last.at).toLocaleDateString('de-DE') : 'noch nicht trainiert'}
              />
              <Tile
                label="Bester Satz"
                value={best ? formatSet(kind, best.weight, best.reps, unit) : '–'}
                hint={best && metric === 'e1rm' ? `1RM ≈ ${w(best.e1rm)}` : ''}
              />
            </div>
            {series.length > 0 && (
              <div>
                <div className="text-[10px] font-bold tracking-wider text-muted uppercase">Letzte Trainings</div>
                <RecentSessions exerciseId={exercise.id} unit={unit} />
              </div>
            )}
            <p className="text-xs text-muted">
              Standard-Schritt: {exercise.defaultWeightStep > 0 ? w(exercise.defaultWeightStep) : '–'}
              {usage && ` · in ${usage.planExercises} Plan-${usage.planExercises === 1 ? 'Übung' : 'Übungen'}, ${usage.workouts} Training${usage.workouts === 1 ? '' : 's'}`}
            </p>

            {exercise.isCustom && (
              <div className="flex gap-2">
                <button
                  onClick={() => navigate(`/exercises/${exercise.id}/edit`)}
                  className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-surface-2 font-semibold"
                >
                  <Pencil className="size-4" /> Bearbeiten
                </button>
                <button onClick={() => setDeleteOpen(true)} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-warn/12 font-semibold text-warn">
                  <Trash2 className="size-4" /> Löschen
                </button>
              </div>
            )}
          </div>
        )}
      </Sheet>
      <ConfirmSheet
        open={!!exercise && deleteOpen}
        title="Übung löschen?"
        text={
          usage
            ? `„${exercise?.name}“ wird ${usage.planExercises > 0 ? `aus ${usage.planExercises} Plan-${usage.planExercises === 1 ? 'Übung' : 'Übungen'} entfernt` : 'gelöscht'}. ${usage.workouts > 0 ? `Deine ${usage.workouts} bisherigen Trainings damit bleiben im Verlauf erhalten.` : ''}`
            : ''
        }
        confirmLabel="Löschen"
        danger
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          if (!exercise) return
          await deleteCustomExercise(exercise.id)
          toast('Übung gelöscht')
          setDeleteOpen(false)
          onClose()
        }}
      />
    </>
  )
}

function Tile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl bg-surface-2 p-3">
      <div className="text-[10px] font-bold tracking-wider text-muted uppercase">{label}</div>
      <div className="mt-0.5 text-base font-extrabold">{value}</div>
      <div className="text-[11px] text-muted">{hint}</div>
    </div>
  )
}

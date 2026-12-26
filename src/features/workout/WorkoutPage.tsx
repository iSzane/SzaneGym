import { ChevronDown, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { LongPressSortable } from '@/components/ui/LongPressSortable'
import { ConfirmSheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import { useSettings } from '@/db/settings'
import { discardWorkout, finishWorkout, reorderWorkoutExercises, setExerciseSkipped, type WorkoutFeedback } from '@/db/workouts'
import { setVolume } from '@/domain/load'
import { formatClock } from '@/lib/date'
import { runAutoBackupIfDue } from '@/platform/autoBackup'
import { CollapsedRow } from './CollapsedRow'
import { ExerciseCard } from './ExerciseCard'
import { FinishSheet } from './FinishSheet'
import { RestBar } from './RestBar'
import { useRestTimer, useWakeLock } from './restTimer'
import { TimePanel } from './TimePanel'
import { TrackItem } from './TrackItem'
import { useRunningWorkout } from './useRunningWorkout'
import { isDone, isPartial, isSkipped } from './workoutRow'

/** Laufendes Training (Gym-Modus): Übungen auf- und zuklappen, abhaken, umsortieren, beenden */
export function WorkoutPage() {
  const navigate = useNavigate()
  const settings = useSettings()
  const location = useLocation()
  // Aufgeklappte Übungen (null = nur die erste offene); nach dem Hinzufügen/Tauschen ist die betroffene Übung offen
  const [openIds, setOpenIds] = useState<string[] | null>(() => {
    const focus = (location.state as { focus?: string } | null)?.focus
    return focus ? [focus] : null
  })
  const [dragging, setDragging] = useState(false)
  const [finishOpen, setFinishOpen] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const stopRest = useRestTimer((s) => s.stop)

  const data = useRunningWorkout()

  useWakeLock(!!data)

  useEffect(() => {
    if (data === null) navigate('/', { replace: true })
  }, [data, navigate])

  if (!data) return null
  const { workout, rows, bodyweight } = data
  const unit = settings?.unit ?? 'kg'
  const firstOpen = rows.find((r) => !isDone(r) && !r.we.skipped)
  // Nur ganz übersprungene Übungen – angefangene gelten als abgeschlossen
  const skippedCount = rows.filter(isSkipped).length
  const openList = openIds ?? [(firstOpen ?? rows[rows.length - 1])?.we.id ?? '']
  const toggleOpen = (id: string) => {
    // Wer eine ganz übersprungene Übung aufklappt, will sie doch machen.
    // Angefangene bleiben übersprungen (orange) – einzelne Sätze öffnet man über ihr oranges Häkchen wieder.
    const r = rows.find((x) => x.we.id === id)
    if (!openList.includes(id) && r && isSkipped(r)) void setExerciseSkipped(id, false)
    setOpenIds(openList.includes(id) ? openList.filter((x) => x !== id) : [...openList, id])
  }
  const volume = rows
    .flatMap((r) => r.sets.filter((s) => s.completedAt && s.setType !== 'warmup').map((s) => setVolume(r.kind, s.actualWeight, s.actualReps ?? 0, bodyweight, r.we.baseWeight)))
    .reduce((a, v) => a + v, 0)
  // Übersprungene Übungen sind nicht „offen“ – sie erscheinen nur als „x übersprungen“
  const openSets = rows.reduce((a, r) => a + (r.we.skipped ? 0 : r.sets.filter((s) => !s.completedAt).length), 0)
  const doneCount = rows.filter(isDone).length

  const onExerciseFinished = (id: string) => {
    const idx = rows.findIndex((r) => r.we.id === id)
    const next = [...rows.slice(idx + 1), ...rows.slice(0, idx)].find((r) => !isDone(r) && !r.we.skipped && r.we.id !== id)
    // Fertige Übung klappt zu, die nächste offene klappt auf
    setOpenIds([...openList.filter((x) => x !== id), ...(next ? [next.we.id] : [])])
    return !!next
  }

  const finish = async (feedback: WorkoutFeedback) => {
    const res = await finishWorkout(workout.id, db, feedback)
    stopRest()
    void runAutoBackupIfDue()
    if (!res) {
      toast('Kein Satz erledigt – Training verworfen')
      navigate('/', { replace: true })
      return
    }
    if (res.correctedEnd) toast(`Ende auf deinen letzten Satz gesetzt (${formatClock(res.correctedEnd)} Uhr)`)
    navigate(`/history/${res.workoutId}`, {
      replace: true,
      state: { justFinished: true, newRecords: res.newRecords },
    })
  }

  return (
    <div className="flex flex-1 flex-col tabular-nums">
      <header className="sticky top-0 z-10 bg-bg/95 px-4 pt-3 pb-2 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/')}
            className="flex size-11 items-center justify-center rounded-xl bg-surface text-muted"
            aria-label="Training minimieren"
          >
            <ChevronDown className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-extrabold">{workout.name}</h1>
          </div>
          <button
            onClick={() => navigate('/workout/add')}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-accent px-3.5 text-sm font-bold text-accent active:bg-accent/10"
          >
            <Plus className="size-4" /> Übung
          </button>
        </div>
        <div className="mt-2.5 flex items-center gap-2.5">
          <div className="flex h-1.5 flex-1 gap-[3px]">
            {rows.map((r) => {
              const done = r.sets.filter((s) => s.completedAt).length
              const cls = isPartial(r) ? 'bg-warn' : isDone(r) ? 'bg-accent' : done > 0 ? 'bg-accent/45' : isSkipped(r) ? 'bg-warn/50' : 'bg-surface-2'
              return <span key={r.we.id} className={`flex-1 rounded-full ${cls} ${openList.includes(r.we.id) ? 'ring-1 ring-text/40' : ''}`} />
            })}
          </div>
          <span className="text-xs font-semibold text-muted">
            {doneCount} / {rows.length}
          </span>
        </div>
      </header>

      <div className="flex-1 space-y-3 px-4 pb-32">
        <TimePanel startedAt={workout.startedAt} rows={rows} volume={volume} unit={unit} />

        <LongPressSortable
          items={rows.map((r) => ({ id: r.we.id, row: r }))}
          onReorder={(ids) => void reorderWorkoutExercises(ids)}
          onDraggingChange={setDragging}
          className="space-y-2"
          renderItem={({ row: r }, drag) => (
            <TrackItem
              status={isPartial(r) ? 'partial' : isDone(r) ? 'done' : isSkipped(r) ? 'skipped' : r === firstOpen ? 'current' : 'open'}
              last={r === rows[rows.length - 1]}
              label={r.exercise?.name ?? 'Übung'}
            >
            {!dragging && openList.includes(r.we.id) ? (
              <ExerciseCard
                key={r.we.id}
                row={r}
                bodyweight={bodyweight}
                settings={settings}
                drag={drag}
                onCollapse={() => toggleOpen(r.we.id)}
                onExerciseFinished={() => {
                  // Letzte Übung fertig → kurz das Häkchen zeigen, dann fragen: beenden oder weitermachen?
                  if (!onExerciseFinished(r.we.id)) setTimeout(() => setFinishOpen(true), 400)
                }}
                onSkip={() => {
                  void setExerciseSkipped(r.we.id, true)
                  // Letzte offene Übung übersprungen → direkt fragen, ob das Training beendet werden soll
                  if (!onExerciseFinished(r.we.id)) setFinishOpen(true)
                }}
              />
            ) : (
              <CollapsedRow
                row={r}
                index={rows.indexOf(r)}
                bodyweight={bodyweight}
                unit={unit}
                drag={drag}
                onOpen={() => toggleOpen(r.we.id)}
              />
            )}
            </TrackItem>
          )
          }
        />

        <div className="flex justify-center pt-3">
          <button onClick={() => setFinishOpen(true)} className="h-12 rounded-xl border border-accent px-8 text-base font-bold text-accent active:bg-accent/10">
            Training beenden
          </button>
        </div>
      </div>

      {settings?.showRestTimer && <RestBar />}

      <FinishSheet
        open={finishOpen}
        openSets={openSets}
        skippedCount={skippedCount}
        onClose={() => setFinishOpen(false)}
        onFinish={(feedback) => void finish(feedback)}
        onDiscard={() => {
          setFinishOpen(false)
          setDiscardOpen(true)
        }}
      />
      <ConfirmSheet
        open={discardOpen}
        title="Training verwerfen?"
        text="Alle Sätze dieses Trainings werden gelöscht."
        confirmLabel="Verwerfen"
        danger
        onClose={() => setDiscardOpen(false)}
        onConfirm={async () => {
          await discardWorkout(workout.id)
          stopRest()
          navigate('/', { replace: true })
        }}
      />
    </div>
  )
}

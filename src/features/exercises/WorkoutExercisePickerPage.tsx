import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { useEffect } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { toast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import { addExerciseToWorkout, getRunningWorkout, swapWorkoutExercise } from '@/db/workouts'
import { ExerciseList } from './ExerciseList'

/** Übung im laufenden Training hinzufügen (oder mit ?swap=<id> eine Übung tauschen). */
export function WorkoutExercisePickerPage() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const swapId = params.get('swap')
  const running = useLiveQuery(async () => (await getRunningWorkout()) ?? null, [])
  const added = useLiveQuery(
    async () => (running ? new Set((await db.workoutExercises.where('workoutId').equals(running.id).toArray()).map((w) => w.exerciseId)) : new Set<string>()),
    [running?.id],
  )

  useEffect(() => {
    if (running === null) navigate('/', { replace: true })
  }, [running, navigate])

  if (!running) return null

  return (
    <>
      <PageHeader title={swapId ? 'Übung tauschen' : 'Übung hinzufügen'} backTo="/workout" />
      <div className="px-4 pb-6">
        <Link
          to={`/exercises/new?wo=${swapId ? `swap:${swapId}` : 'add'}`}
          className="mb-3 flex h-12 items-center justify-center gap-2 rounded-xl border border-dashed border-border font-medium text-accent"
        >
          <Plus className="size-5" /> Eigene Übung anlegen
        </Link>
        <ExerciseList
          alreadyAdded={added}
          onPick={async (exercise) => {
            try {
              const we = swapId ? await swapWorkoutExercise(swapId, exercise.id) : await addExerciseToWorkout(running.id, exercise.id)
              toast(swapId ? `Getauscht gegen ${exercise.name}` : `${exercise.name} hinzugefügt`)
              navigate('/workout', { replace: true, state: { focus: we.id } })
            } catch (err) {
              toast(err instanceof Error ? err.message : 'Das hat nicht geklappt')
            }
          }}
        />
      </div>
    </>
  )
}

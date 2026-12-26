import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { toast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import { addExerciseToDay, getDayExercises, swapPlanExercise } from '@/db/plans'
import { syncPlanStartWeights } from '@/db/workouts'
import { ExerciseList } from './ExerciseList'

export function ExercisePickerPage() {
  const { planId = '', dayId = '' } = useParams()
  const navigate = useNavigate()
  // ?swap=<Plan-Übung>: Auswahl ersetzt diese Übung statt eine neue hinzuzufügen
  const swapId = useSearchParams()[0].get('swap')
  const swapOld = useLiveQuery(async () => {
    const pe = swapId ? await db.planExercises.get(swapId) : undefined
    return pe ? db.exercises.get(pe.exerciseId) : undefined
  }, [swapId])
  const back = `/plans/${planId}/days/${dayId}`
  const added = useLiveQuery(async () => new Set((await getDayExercises(dayId)).map((p) => p.exerciseId)), [dayId])

  return (
    <>
      <PageHeader title={swapId ? 'Übung tauschen' : 'Übung hinzufügen'} eyebrow={swapOld ? `Statt: ${swapOld.name}` : undefined} backTo={back} />
      <div className="mx-auto max-w-lg px-4 pb-6">
        {!swapId && (
        <Link
          to={`/exercises/new?plan=${planId}&day=${dayId}`}
          className="mb-3 flex h-12 items-center justify-center gap-2 rounded-xl border border-dashed border-border font-medium text-accent"
        >
          <Plus className="size-5" /> Eigene Übung anlegen
        </Link>
        )}
        <ExerciseList
          alreadyAdded={added}
          initialMuscle={swapOld?.primaryMuscle}
          onPick={async (exercise) => {
            if (swapId) {
              await swapPlanExercise(swapId, exercise)
              // Schon trainiert? Dann steht das Gewicht fürs nächste Mal sofort im Plan
              await syncPlanStartWeights([exercise.id])
              toast(swapOld ? `${exercise.name} statt ${swapOld.name}` : `${exercise.name} getauscht`)
            } else {
              await addExerciseToDay(dayId, exercise)
              toast(`${exercise.name} hinzugefügt`)
            }
            navigate(back, { replace: true })
          }}
        />
      </div>
    </>
  )
}

import { useLiveQuery } from 'dexie-react-hooks'
import { Plus } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { toast } from '@/components/ui/Toast'
import { addExerciseToDay, getDayExercises } from '@/db/plans'
import { ExerciseList } from './ExerciseList'

export function ExercisePickerPage() {
  const { planId = '', dayId = '' } = useParams()
  const navigate = useNavigate()
  const back = `/plans/${planId}/days/${dayId}`
  const added = useLiveQuery(async () => new Set((await getDayExercises(dayId)).map((p) => p.exerciseId)), [dayId])

  return (
    <>
      <PageHeader title="Übung hinzufügen" backTo={back} />
      <div className="mx-auto max-w-lg px-4 pb-6">
        <Link
          to={`/exercises/new?plan=${planId}&day=${dayId}`}
          className="mb-3 flex h-12 items-center justify-center gap-2 rounded-xl border border-dashed border-border font-medium text-accent"
        >
          <Plus className="size-5" /> Eigene Übung anlegen
        </Link>
        <ExerciseList
          alreadyAdded={added}
          onPick={async (exercise) => {
            await addExerciseToDay(dayId, exercise)
            toast(`${exercise.name} hinzugefügt`)
            navigate(back, { replace: true })
          }}
        />
      </div>
    </>
  )
}

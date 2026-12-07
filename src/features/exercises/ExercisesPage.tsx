import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { ExerciseList } from './ExerciseList'

export function ExercisesPage() {
  return (
    <>
      <PageHeader
        title="Übungen"
        backTo="/plans"
        action={
          <Link to="/exercises/new" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-bg" aria-label="Eigene Übung anlegen">
            <Plus className="size-[22px]" strokeWidth={2.6} />
          </Link>
        }
      />
      <div className="px-4 pb-6">
        <ExerciseList />
      </div>
    </>
  )
}

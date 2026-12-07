import { PageHeader } from '@/components/ui/PageHeader'
import { MuscleMap } from './MuscleMap'

export function MusclesPage() {
  return (
    <>
      <PageHeader title="Muskeln" />
      <div className="space-y-3 px-4 pb-6 tabular-nums">
        <MuscleMap />
      </div>
    </>
  )
}

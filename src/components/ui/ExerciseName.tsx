import type { ReactNode } from 'react'
import type { Equipment } from '@/db/types'
import { exerciseParts } from '@/lib/exerciseName'

/** Übung in Listen: Titel, darunter klein und grau die Ausführung (Maschine, Kabel, Kurzhantel …) */
export function ExerciseName({ exercise, className = 'text-sm font-semibold', children }: { exercise: { name: string; equipment?: Equipment } | undefined; className?: string; children?: ReactNode }) {
  const { title, sub } = exerciseParts(exercise)
  return (
    <span className="flex min-w-0 flex-1 flex-col leading-tight">
      <span className={`truncate ${className}`}>
        <span>{title}</span>
        {children}
      </span>
      {sub && <span className="truncate text-[11px] text-muted">{sub}</span>}
    </span>
  )
}

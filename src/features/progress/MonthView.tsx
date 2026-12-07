import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { db } from '@/db/db'
import { dayLabel, type WorkoutSummary } from '@/db/stats'
import { formatDuration } from '@/features/workout/formatStats'
import { labelStyle } from '@/lib/labelColors'

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

/** Kalender eines Monats: an jedem Trainingstag das Kürzel der Einheit, antippen öffnet sie. */
export function MonthView({ summaries, back }: { summaries: WorkoutSummary[]; back: string }) {
  const [offset, setOffset] = useState(0) // Monate zurück
  const now = new Date()
  const first = new Date(now.getFullYear(), now.getMonth() - offset, 1)
  const daysInMonth = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate()
  const lead = (first.getDay() + 6) % 7 // leere Felder vor dem 1. (Woche beginnt Montag)
  const shortLabels = useLiveQuery(async () => new Map((await db.planDays.toArray()).map((d) => [d.id, d])), [])

  // Einheiten dieses Monats je Kalendertag (neueste zuerst, wie summaries)
  const byDay = new Map<number, WorkoutSummary[]>()
  for (const s of summaries) {
    const d = new Date(s.workout.startedAt)
    if (d.getFullYear() !== first.getFullYear() || d.getMonth() !== first.getMonth()) continue
    const list = byDay.get(d.getDate()) ?? []
    list.push(s)
    byDay.set(d.getDate(), list)
  }
  const inMonth = [...byDay.values()].flat()
  const totalMs = inMonth.reduce((a, s) => a + s.durationMs, 0)
  const isToday = (day: number) => offset === 0 && day === now.getDate()
  const sameYear = first.getFullYear() === now.getFullYear()
  const title = first.toLocaleDateString('de-DE', sameYear ? { month: 'long' } : { month: 'long', year: 'numeric' })

  return (
    <section className="space-y-3 rounded-[20px] bg-surface p-3.5" aria-label="Monatsansicht">
      <div className="flex items-center justify-between">
        <button onClick={() => setOffset(offset + 1)} className="flex size-10 items-center justify-center rounded-xl bg-surface-2 text-muted" aria-label="Vorheriger Monat">
          <ChevronLeft className="size-5" />
        </button>
        <div className="text-center">
          <div className="font-bold capitalize">{title}</div>
          <div className="text-[11px] text-muted">
            {inMonth.length} {inMonth.length === 1 ? 'Einheit' : 'Einheiten'}
            {inMonth.length > 0 && ` · ${formatDuration(totalMs)}`}
          </div>
        </div>
        <button
          onClick={() => setOffset(Math.max(0, offset - 1))}
          disabled={offset === 0}
          className="flex size-10 items-center justify-center rounded-xl bg-surface-2 text-muted disabled:opacity-30"
          aria-label="Nächster Monat"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((d) => (
          <span key={d} className="text-[10px] font-bold text-muted">
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }, (_, i) => {
          const day = i + 1
          const items = byDay.get(day)
          const s = items?.[0]
          const ring = isToday(day) ? 'shadow-[inset_0_0_0_2px_var(--color-accent)]' : ''
          if (!s) {
            return (
              <span key={day} className={`flex aspect-square flex-col items-center justify-center rounded-[10px] bg-surface-2/50 text-[11px] text-muted ${ring}`}>
                {day}
              </span>
            )
          }
          const label = dayLabel({ name: s.workout.name, shortLabel: s.workout.planDayId ? shortLabels?.get(s.workout.planDayId)?.shortLabel : undefined })
          const color = s.workout.planDayId ? shortLabels?.get(s.workout.planDayId)?.labelColor : undefined
          return (
            <Link
              key={day}
              to={`/history/${s.workout.id}`}
              state={{ back }}
              aria-label={`${day}. – ${items!.map((x) => x.workout.name).join(', ')}`}
              className={`relative flex aspect-square flex-col items-center justify-center rounded-[10px] active:brightness-125 ${ring}`}
              style={labelStyle(color)}
            >
              <span className="text-[9px] leading-none font-semibold text-muted">{day}</span>
              <span className="mt-0.5 text-[11px] leading-none font-extrabold">{label}</span>
              {items!.length > 1 && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-current" aria-hidden />}
            </Link>
          )
        })}
      </div>
    </section>
  )
}

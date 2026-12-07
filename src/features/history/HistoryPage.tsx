import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, ChevronDown, ClipboardList, Clock, History, Star, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/ui/EmptyState'
import { PageHeader } from '@/components/ui/PageHeader'
import { ConfirmSheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { workoutSummaries, type WorkoutSummary } from '@/db/stats'
import { discardWorkout } from '@/db/workouts'
import { formatDelta, formatDuration } from '@/features/workout/formatStats'

interface MonthGroup {
  key: string
  label: string
  items: WorkoutSummary[]
}

/** Trainings nach Monat gruppiert – neueste zuerst (summaries sind schon so sortiert) */
export function groupByMonth(summaries: WorkoutSummary[]): MonthGroup[] {
  const groups: MonthGroup[] = []
  for (const s of summaries) {
    const d = new Date(s.workout.startedAt)
    const key = `${d.getFullYear()}-${d.getMonth()}`
    let g = groups[groups.length - 1]
    if (!g || g.key !== key) {
      g = { key, label: d.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' }).toUpperCase(), items: [] }
      groups.push(g)
    }
    g.items.push(s)
  }
  return groups
}

/** Historie: alle abgeschlossenen Einheiten, nach Monaten auf- und zuklappbar. Antippen öffnet die Einheit. */
export function HistoryPage() {
  const summaries = useLiveQuery(() => workoutSummaries(), [])
  // Standard: alle Monate zugeklappt – danach gilt, was der Nutzer ein-/ausgeklappt hat
  const [toggled, setToggled] = useState<Record<string, boolean>>({})
  const [deleting, setDeleting] = useState<WorkoutSummary | null>(null)

  if (!summaries) return <PageHeader title="Historie" />
  const months = groupByMonth(summaries)

  return (
    <>
      <PageHeader title="Historie" />
      <div className="space-y-2.5 px-4 pb-6 tabular-nums">
        {months.length === 0 && (
          <section className="rounded-[20px] bg-surface">
            <EmptyState icon={History} title="Noch keine Trainings" text="Abgeschlossene Einheiten erscheinen hier, nach Monaten sortiert." />
          </section>
        )}

        {months.map((m) => {
          const open = toggled[m.key] ?? false
          return (
            <section key={m.key} aria-label={m.label} className="overflow-hidden rounded-2xl bg-surface">
              <h2>
                <button
                  onClick={() => setToggled({ ...toggled, [m.key]: !open })}
                  aria-expanded={open}
                  className="flex min-h-14 w-full items-center gap-2 bg-surface-2 px-4 text-left"
                >
                  <span className="flex-1 text-[15px] font-semibold tracking-wide">{m.label}</span>
                  <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-accent px-2 text-xs font-bold text-bg">{m.items.length}</span>
                  <ChevronDown className={`size-5 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
              </h2>
              {open && (
                <ul className="divide-y divide-surface-2">
                  {m.items.map((s) => (
                    <li key={s.workout.id} className="flex items-center gap-2 py-3 pr-2 pl-4">
                      <Link to={`/history/${s.workout.id}`} state={{ back: '/history' }} className="flex min-w-0 flex-1 flex-col gap-2 active:opacity-70">
                        <span className="flex items-center gap-2.5">
                          <ClipboardList className="size-5 shrink-0 text-accent" />
                          <span className="truncate text-[17px] font-semibold text-accent">{s.workout.name}</span>
                        </span>
                        <span className="flex flex-wrap items-center gap-2 pl-[30px]">
                          <Chip icon={<CalendarDays className="size-3.5" />}>
                            {new Date(s.workout.startedAt).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })}
                          </Chip>
                          <DeltaChip delta={s.delta} />
                          <Chip icon={<Clock className="size-3.5" />}>{formatDuration(s.durationMs)}</Chip>
                          {s.workout.rating && (
                            <span className="flex h-7 items-center gap-1 rounded-full bg-surface-2 px-2.5 text-[13px] font-semibold text-warn" aria-label={`Bewertung ${s.workout.rating} von 5 Sternen`}>
                              <Star className="size-3.5 fill-warn" />
                              {s.workout.rating}/5
                            </span>
                          )}
                        </span>
                        {(s.workout.ratingNote || (s.workout.notes && s.workout.notes !== 'Import aus Datei')) && (
                          <span className="truncate pl-[30px] text-xs text-muted">{[s.workout.notes === 'Import aus Datei' ? '' : s.workout.notes, s.workout.ratingNote].filter(Boolean).join(' – ')}</span>
                        )}
                      </Link>
                      <button
                        onClick={() => setDeleting(s)}
                        className="flex size-11 shrink-0 items-center justify-center rounded-xl text-muted active:bg-surface-2"
                        aria-label={`${s.workout.name} vom ${new Date(s.workout.startedAt).toLocaleDateString('de-DE')} löschen`}
                      >
                        <Trash2 className="size-5" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )
        })}
      </div>

      <ConfirmSheet
        open={!!deleting}
        title="Training löschen?"
        text={
          deleting
            ? `„${deleting.workout.name}“ vom ${new Date(deleting.workout.startedAt).toLocaleDateString('de-DE')} wird mit allen Sätzen gelöscht. Das lässt sich nicht rückgängig machen.`
            : ''
        }
        confirmLabel="Löschen"
        danger
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return
          await discardWorkout(deleting.workout.id)
          toast('Training gelöscht')
        }}
      />
    </>
  )
}

function Chip({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <span className="flex h-7 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-[13px] text-text/90">
      <span className="text-muted">{icon}</span>
      {children}
    </span>
  )
}

/** Veränderung der Leistung ggü. der vorherigen Einheit derselben Übungen: grün = besser, rot = schlechter */
function DeltaChip({ delta }: { delta: number | null }) {
  const tone = delta == null ? 'flat' : delta > 0.0005 ? 'up' : delta < -0.0005 ? 'down' : 'flat'
  return (
    <span
      className={`flex h-7 items-center rounded-full bg-surface-2 px-3 text-[13px] font-semibold ${tone === 'up' ? 'text-success' : tone === 'down' ? 'text-warn' : 'text-muted'}`}
    >
      {delta == null ? 'neu' : formatDelta(delta)}
    </span>
  )
}

import { useLiveQuery } from 'dexie-react-hooks'
import { Gauge, LayoutGrid, Scale, TrendingUp, Dumbbell } from 'lucide-react'
import { useLocation, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { db } from '@/db/db'
import { useSettings } from '@/db/settings'
import { workoutSummaries } from '@/db/stats'
import { BodyView } from '@/features/body/BodyView'
import { ExerciseView } from './ExerciseView'
import { KpiView } from './KpiView'
import { OverviewView } from './OverviewView'

type Tab = 'overview' | 'exercise' | 'kpis' | 'body'
const TABS: [Tab, string, typeof Gauge][] = [
  ['overview', 'Übersicht', LayoutGrid],
  ['exercise', 'Übung', Dumbbell],
  ['kpis', 'KPIs', Gauge],
  ['body', 'Körper', Scale],
]
// Frühere Namen der Reiter (Links, Lesezeichen)
const LEGACY: Record<string, Tab> = { history: 'overview', exercises: 'exercise', stats: 'kpis' }

export function ProgressPage() {
  const settings = useSettings()
  const unit = settings?.unit ?? 'kg'
  // Zustand in der URL, damit „Zurück“ aus einer Einheit genau hierher führt: ?tab=… · ?plan=<planId>
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const raw = params.get('tab') ?? ''
  const tab: Tab = TABS.some(([t]) => t === raw) ? (raw as Tab) : (LEGACY[raw] ?? 'overview')
  const updateParams = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v == null) next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }
  const back = `${location.pathname}${location.search}`

  const summaries = useLiveQuery(() => workoutSummaries(), [])
  const plans = useLiveQuery(async () => {
    const [ps, ds] = await Promise.all([db.plans.toArray(), db.planDays.toArray()])
    return ps.map((p) => ({ plan: p, dayIds: new Set(ds.filter((d) => d.planId === p.id).map((d) => d.id)) }))
  }, [])

  // Pläne, aus denen es Trainings gibt – nur dann ist der Filter sinnvoll
  const used = (plans ?? []).filter((p) => (summaries ?? []).some((s) => s.workout.planDayId && p.dayIds.has(s.workout.planDayId)))
  const activePlan = used.find((p) => p.plan.id === params.get('plan'))
  const visible = activePlan ? (summaries ?? []).filter((s) => s.workout.planDayId && activePlan.dayIds.has(s.workout.planDayId)) : (summaries ?? [])
  const noWorkouts = summaries?.length === 0 && tab !== 'body'
  const showPlanFilter = (tab === 'overview' || tab === 'kpis') && !noWorkouts && used.length > 1

  return (
    <>
      <PageHeader title="Fortschritt" />
      <div className="space-y-3 px-4 pb-6 tabular-nums">
        <div className="grid grid-cols-4 rounded-xl bg-surface p-[3px]" role="tablist">
          {TABS.map(([v, label, Icon]) => (
            <button
              key={v}
              role="tab"
              aria-selected={tab === v}
              onClick={() => updateParams({ tab: v === 'overview' ? null : v })}
              className={`flex items-center justify-center gap-1 rounded-[9px] py-2 text-[12.5px] ${tab === v ? 'bg-border font-bold' : 'font-semibold text-muted'}`}
            >
              <Icon className={`size-3.5 ${tab === v ? 'text-accent' : ''}`} aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {showPlanFilter && (
          <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-0.5" role="group" aria-label="Nach Plan filtern">
            {[{ id: null, label: 'Alle Pläne' }, ...used.map((p) => ({ id: p.plan.id, label: p.plan.name }))].map((o) => (
              <button
                key={o.id ?? 'all'}
                aria-pressed={(activePlan?.plan.id ?? null) === o.id}
                onClick={() => updateParams({ plan: o.id })}
                className={`h-8 shrink-0 rounded-full px-3 text-[12px] font-bold whitespace-nowrap ${(activePlan?.plan.id ?? null) === o.id ? 'bg-text text-bg' : 'bg-surface text-muted'}`}
              >
                {o.label}
              </button>
            ))}
          </div>
        )}

        {noWorkouts && (
          <section className="rounded-[20px] bg-surface">
            <EmptyState icon={TrendingUp} title="Noch keine Trainings" text="Nach deinem ersten Training siehst du hier Übersicht, KPIs und Kurven pro Übung." />
          </section>
        )}

        {tab === 'overview' && !noWorkouts && summaries && <OverviewView summaries={visible} back={back} />}
        {tab === 'exercise' && !noWorkouts && <ExerciseView unit={unit} summaries={summaries ?? []} dayKey={params.get('day')} onDayChange={(k) => updateParams({ day: k })} />}
        {tab === 'kpis' && !noWorkouts && summaries && <KpiView summaries={visible} unit={unit} />}
        {tab === 'body' && <BodyView />}
      </div>
    </>
  )
}

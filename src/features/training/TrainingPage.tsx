import { ExerciseName } from '@/components/ui/ExerciseName'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, ClipboardCheck, ClipboardList, Dumbbell, Minus, Play, Trophy, TriangleAlert } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { EmptyState } from '@/components/ui/EmptyState'
import { ButtonLink } from '@/components/ui/Button'
import { DEFAULT_LABEL_COLOR, labelStyle } from '@/lib/labelColors'
import { DayBadge } from '@/components/DayBadge'
import { DayIcon, dayIconDef } from '@/lib/dayIcons'
import { MonthView } from '@/features/progress/MonthView'
import { db } from '@/db/db'
import { getDays, nextPlanDay } from '@/db/plans'
import { useSettings } from '@/db/settings'
import { estimateDayMinutes } from '@/domain/workoutEta'
import { lastSavedAt } from '@/domain/backupReminder'
import { DAY_MS, dayLabel, daysSince, lastDoneAt, periodStats, recencyClass, relativeDayLong, startOfWeek, workoutSummaries } from '@/db/stats'
import { getRunningWorkout, planDaySuggestions, startWorkout } from '@/db/workouts'
import { formatLoad, formatRepRange } from '@/lib/format'
import { loadKind } from '@/domain/load'
import { formatDelta } from '@/features/workout/formatStats'
import { useNow } from '@/features/workout/restTimer'

const WEEKDAYS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

export function TrainingPage() {
  const navigate = useNavigate()
  const settings = useSettings()
  const now = useNow(30_000)
  const todayIndex = (new Date(now).getDay() + 6) % 7
  const activePlanId = settings?.activePlanId
  const unit = settings?.unit ?? 'kg'

  // Neu berechnen, sobald ein neuer Tag beginnt – die App bleibt auf dem Handy oft tagelang offen
  const today = new Date(now).toDateString()
  const [monthOpen, setMonthOpen] = useState(false)
  const overview = useLiveQuery(async () => {
    const summaries = await workoutSummaries()
    const weekStart = startOfWeek()
    const week: ({ label: string; workoutId: string; color?: string } | null)[] = Array.from({ length: 7 }, () => null)
    const thisWeek = summaries.filter((s) => s.workout.startedAt >= weekStart)
    // Eigenes Kürzel des Trainingstags (falls gesetzt) – sonst aus dem Trainingsnamen abgeleitet
    const dayIds = [...new Set(thisWeek.map((s) => s.workout.planDayId).filter((id): id is string => !!id))]
    const days = new Map((await db.planDays.bulkGet(dayIds)).filter((d) => !!d).map((d) => [d.id, d]))
    for (const s of thisWeek) {
      const i = (new Date(s.workout.startedAt).getDay() + 6) % 7
      week[i] ??= {
        label: dayLabel({ name: s.workout.name, shortLabel: s.workout.planDayId ? days.get(s.workout.planDayId)?.shortLabel : undefined }),
        workoutId: s.workout.id,
        color: s.workout.planDayId ? days.get(s.workout.planDayId)?.labelColor : undefined,
      }
    }
    return { stats: periodStats(summaries, Date.now() - 30 * DAY_MS), summaries, week, total: summaries.length, running: await getRunningWorkout() }
  }, [today])

  const data = useLiveQuery(async () => {
    if (!activePlanId) return null
    const plan = await db.plans.get(activePlanId)
    if (!plan) return null
    return { plan, days: await getDays(plan.id), next: await nextPlanDay(plan.id) }
  }, [activePlanId])

  const [selectedDayId, setSelectedDayId] = useState<string | null>(null)
  useEffect(() => {
    setSelectedDayId(null)
  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- anderer aktiver Plan → Tagesauswahl zurücksetzen
  }, [activePlanId])
  const dayId = selectedDayId ?? data?.next?.id ?? null

  const planned = useLiveQuery(async () => (dayId ? planDaySuggestions(dayId) : []), [dayId])

  const lastDone = useLiveQuery(async () => (dayId ? ((await lastDoneAt(dayId)) ?? null) : undefined), [dayId])
  const day = data?.days.find((d) => d.id === dayId)
  const isNext = day?.id === data?.next?.id
  const running = overview?.running
  // Erinnern, sobald die letzte Sicherung über 7 Tage her ist – aber erst, wenn es etwas zu sichern gibt.
  // Android: die automatische Sicherung (Dokumente/SzaneGym) zählt mit, solange sie klappt.
  const lastSaved = settings ? lastSavedAt(settings) : 0
  const backupDue = !!settings && (overview?.total ?? 0) > 0 && now - lastSaved > 7 * DAY_MS
  const increases = planned?.filter((p) => p.suggestion.type === 'weight_up').length ?? 0
  const minutes = estimateDayMinutes((planned ?? []).map((p) => p.pe))
  const stats = overview?.stats
  const date = new Date(now).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })

  const start = async () => {
    if (!dayId) return
    await startWorkout(dayId)
    navigate('/workout')
  }

  return (
    <>
      <PageHeader
        eyebrow={date}
        title={settings?.userName ? <>Hi <span className="text-accent">{settings.userName}</span></> : 'Training'}
        alert={
          backupDue && (
            <Link to="/settings" className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface text-orange-400 active:bg-surface-2" aria-label="Zeit für ein Backup – Einstellungen öffnen" title="Zeit für ein Backup">
              <TriangleAlert className="size-5" />
            </Link>
          )
        }
      />
      <div className="space-y-3 px-4 pb-6 tabular-nums">
        <section aria-label="Diese Woche" className="rounded-2xl bg-surface">
         <div
          role="button"
          tabIndex={0}
          aria-expanded={monthOpen}
          aria-label={monthOpen ? 'Monatsansicht schließen' : 'Monatsansicht öffnen'}
          onClick={() => setMonthOpen(!monthOpen)}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setMonthOpen(!monthOpen)}
          className="flex justify-between px-3.5 pt-3"
         >
          {WEEKDAYS.map((d, i) => {
            const mark = overview?.week[i]
            const isToday = i === todayIndex
            return (
              <div key={d} className="flex w-10 flex-col items-center gap-1.5">
                <span className={`text-[11px] font-semibold ${isToday ? 'text-text' : 'text-muted'}`}>{d}</span>
                {(() => {
                  const cls = `flex size-[30px] items-center justify-center rounded-[10px] text-[10px] font-bold ${mark ? 'active:brightness-125' : 'bg-surface-2 text-accent'} ${isToday ? 'shadow-[inset_0_0_0_2px_var(--color-accent)]' : ''}`
                  return mark ? (
                    <Link to={`/history/${mark.workoutId}`} state={{ back: '/' }} onClick={(e) => e.stopPropagation()} className={cls} style={labelStyle(mark.color)} aria-label={`Einheit am ${d} öffnen`}>
                      {mark.label}
                    </Link>
                  ) : (
                    <span className={cls} />
                  )
                })()}
              </div>
            )
          })}
         </div>
         <button onClick={() => setMonthOpen(!monthOpen)} className="flex h-6 w-full items-center justify-center text-muted" aria-label="Monatsansicht umschalten" tabIndex={-1}>
           <ChevronDown className={`size-4 transition-transform ${monthOpen ? 'rotate-180' : ''}`} />
         </button>
        </section>
        {monthOpen && overview && <MonthView summaries={overview.summaries} back="/" />}

        <div className="grid grid-cols-3 gap-2">
          <StatTile icon={<ClipboardCheck />} value={stats ? String(stats.workouts) : '–'} label="Einheiten · 30 T." to="/progress" />
          <StatTile
            icon={stats?.delta == null ? <Minus /> : stats.delta >= 0 ? <ArrowUp strokeWidth={2.75} /> : <ArrowDown strokeWidth={2.75} />}
            value={stats?.delta == null ? '–' : formatDelta(stats.delta)}
            label="Leistung · 30 T."
            tone={stats?.delta == null ? undefined : stats.delta >= 0 ? 'up' : 'down'}
          />
          <StatTile icon={<Trophy />} value={stats ? String(stats.records) : '–'} label="Rekorde · 30 T." />
        </div>

        {running && (
          <Link to="/workout" className="flex items-center gap-3 rounded-[20px] border border-accent/50 bg-accent/10 p-4">
            <span className="relative flex size-3">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
              <span className="relative inline-flex size-3 rounded-full bg-accent" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="font-bold">Training läuft: {running.name}</div>
              <div className="text-xs text-muted">seit {Math.max(1, Math.round((now - running.startedAt) / 60000))} min</div>
            </div>
            <span className="rounded-xl bg-accent px-3 py-2 text-sm font-bold text-bg">Fortsetzen</span>
          </Link>
        )}

        {data === null && (
          <section className="rounded-[20px] bg-surface">
            <EmptyState
              icon={Dumbbell}
              title="Noch kein aktiver Plan"
              text="Erstelle einen Plan, wähle eine Vorlage oder importiere einen Plan von deinem Trainingspartner."
            >
              <ButtonLink to="/plans" className="w-full">
                <ClipboardList className="size-5" />
                Zu den Plänen
              </ButtonLink>
            </EmptyState>
          </section>
        )}

        {data && (
          <section className="space-y-3 rounded-[20px] bg-surface p-4">
            <div className="flex items-center justify-between gap-2">
              <Link to={`/plans/${data.plan.id}`} className="flex min-w-0 items-center gap-0.5 text-xs font-medium text-muted">
                <span className="truncate">{data.plan.name}</span>
                <ChevronRight className="size-3.5 shrink-0" />
              </Link>
              {day && (
                <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${isNext ? 'bg-accent text-bg' : 'bg-surface-2 text-muted'}`}>
                  {isNext ? 'ALS NÄCHSTES' : 'AUSGEWÄHLT'}
                </span>
              )}
            </div>

            {data.days.length === 0 ? (
              <p className="py-4 text-center text-muted">
                Der Plan hat noch keine Trainingstage.{' '}
                <Link to={`/plans/${data.plan.id}`} className="text-accent">
                  Jetzt anlegen
                </Link>
              </p>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="flex min-w-0 items-center gap-2 text-2xl font-extrabold tracking-tight">
                    {day && dayIconDef(day.icon) && <DayBadge day={day} size={32} />}
                    <span className="truncate">{day?.name}</span>
                  </h2>
                  <span className="shrink-0 text-xs text-muted">
                    {planned?.length ?? 0} Übungen{minutes > 0 && ` · ~${minutes} min`}
                  </span>
                </div>
                {lastDone !== undefined && (
                  <p className="-mt-1.5 text-xs text-muted">
                    {lastDone === null ? (
                      'Noch nie gemacht'
                    ) : (
                      <>
                        Zuletzt gemacht:{' '}
                        <span className={`font-semibold ${recencyClass(daysSince(lastDone, now))}`}>{relativeDayLong(lastDone, now)}</span>
                      </>
                    )}
                  </p>
                )}

                {data.days.length > 1 && (
                  <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none]">
                    {data.days.map((d) => (
                      <button
                        key={d.id}
                        onClick={() => setSelectedDayId(d.id)}
                        className={`flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-xs font-semibold ${d.id === dayId ? 'bg-surface-2 text-text' : 'border border-border text-muted'}`}
                      >
                        {dayIconDef(d.icon) && (
                          <span style={{ color: d.labelColor ?? DEFAULT_LABEL_COLOR }}>
                            <DayIcon icon={d.icon} className="size-4" />
                          </span>
                        )}
                        {d.name}
                      </button>
                    ))}
                  </div>
                )}

                <div>
                  <div className="grid grid-cols-[18px_minmax(0,1fr)_56px_72px] items-center gap-2.5 border-b border-surface-2 px-1 pb-1 text-[10px] font-bold tracking-wider text-muted">
                    <span>NR</span>
                    <span>ÜBUNG</span>
                    <span className="text-right">WDH</span>
                    <span className="text-right">KG</span>
                  </div>
                  <ol>
                    {planned?.map(({ pe, exercise, suggestion, last }, i) => {
                      const up = suggestion.type === 'weight_up'
                      const down = suggestion.type === 'weight_down'
                      const kind = loadKind(exercise)
                      return (
                        <li key={pe.id} className="grid grid-cols-[18px_minmax(0,1fr)_56px_72px] items-center gap-2.5 border-b border-surface-2 px-1 py-2 last:border-0">
                          <span className="text-xs font-semibold text-muted">{i + 1}</span>
                          <ExerciseName exercise={exercise} className="text-sm font-medium">
                            {last.length === 0 && <span className="ml-1.5 text-[10px] font-semibold text-muted">neu</span>}
                          </ExerciseName>
                          <span className="text-right text-[12px] whitespace-nowrap text-muted">
                            {pe.sets}×{formatRepRange(kind, pe.repMin, pe.repMax)}
                          </span>
                          <span className={`text-right text-[13px] font-bold whitespace-nowrap ${up ? 'text-suggest' : down ? 'text-warn' : ''}`}>
                            {kind === 'time' ? '–' : formatLoad(kind, suggestion.weight, unit)}
                            {up && ' ↑'}
                            {down && ' ↓'}
                          </span>
                        </li>
                      )
                    })}
                  </ol>
                </div>

                {increases > 0 && (
                  <p className="flex items-center gap-2 text-xs font-medium text-suggest">
                    <ArrowUp className="size-3.5" strokeWidth={2.5} />
                    {increases === 1 ? '1 Steigerung vorgeschlagen' : `${increases} Steigerungen vorgeschlagen`}
                  </p>
                )}

                {running ? (
                  <Link to="/workout" className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-surface-2 text-[17px] font-extrabold">
                    Laufendes Training fortsetzen
                  </Link>
                ) : (
                  <button
                    onClick={() => void start()}
                    disabled={!planned?.length}
                    className="flex h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-accent text-[17px] font-extrabold text-bg active:brightness-90 disabled:opacity-40"
                  >
                    <Play className="size-[18px] fill-current" /> Training starten
                  </button>
                )}
              </>
            )}
          </section>
        )}
      </div>
    </>
  )
}

function StatTile({ icon, value, label, tone, to }: { icon: React.ReactNode; value: string; label: string; tone?: 'up' | 'down'; to?: string }) {
  const color = tone === 'up' ? 'text-success' : tone === 'down' ? 'text-danger' : ''
  const content = (
    <>
      <div className={`flex items-center justify-center gap-1 text-[19px] leading-tight font-extrabold whitespace-nowrap ${color}`}>
        <span className={`flex shrink-0 [&>svg]:size-4 ${color || 'text-accent'}`}>{icon}</span>
        {value}
      </div>
      <div className="mt-0.5 text-center text-[10.5px] whitespace-nowrap text-muted">
        {label}
        {to && <ChevronRight className="absolute top-1.5 right-1 size-3 text-muted" />}
      </div>
    </>
  )
  return to ? (
    <Link to={to} className="relative rounded-[14px] bg-surface px-1.5 py-3 active:bg-surface-2" aria-label={`${label} – Verlauf öffnen`}>
      {content}
    </Link>
  ) : (
    <div className="rounded-[14px] bg-surface px-1.5 py-3">{content}</div>
  )
}

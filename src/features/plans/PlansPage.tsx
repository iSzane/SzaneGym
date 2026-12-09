import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, ChevronRight, Cog, ClipboardCheck, ClipboardPaste, Download, Hourglass, LayoutTemplate, Library, Minus, Plus, Share2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { headerButton, PageHeader } from '@/components/ui/PageHeader'
import { Sheet } from '@/components/ui/Sheet'
import { db } from '@/db/db'
import { createPlan, getDayExercises, getDays, nextPlanDay } from '@/db/plans'
import { useSettings } from '@/db/settings'
import { DAY_MS, dayLabel, daysSince, recencyClass, dayShortLabel, relativeDay, workoutSummaries } from '@/db/stats'
import { DEFAULT_LABEL_COLOR, labelStyle } from '@/lib/labelColors'
import { formatDelta } from '@/features/workout/formatStats'
import { ShareSheet } from '../share/ShareSheet'

export function PlansPage() {
  const navigate = useNavigate()
  const settings = useSettings()
  const [newOpen, setNewOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [name, setName] = useState('')
  const activeId = settings?.activePlanId

  const exerciseCount = useLiveQuery(() => db.exercises.count(), [])
  const data = useLiveQuery(async () => {
    const plans = await db.plans.orderBy('updatedAt').reverse().toArray()
    const allDays = await db.planDays.toArray()
    const summaries = await workoutSummaries()
    const active = plans.find((p) => p.id === activeId)

    let activeInfo = null
    if (active) {
      const days = await getDays(active.id)
      const next = await nextPlanDay(active.id)
      const dayIds = new Set(days.map((d) => d.id))
      const planWorkouts = summaries.filter((s) => s.workout.planDayId && dayIds.has(s.workout.planDayId))
      const deltas = planWorkouts.map((s) => s.delta).filter((d): d is number => d != null)
      const progress = deltas.length ? deltas.reduce((a, d) => a * (1 + d), 1) - 1 : null
      let exerciseTotal = 0
      const dayRows = await Promise.all(
        days.map(async (d) => {
          const pes = await getDayExercises(d.id)
          exerciseTotal += pes.length
          const last = planWorkouts.find((s) => s.workout.planDayId === d.id)
          return {
            ...d,
            count: pes.length,
            sets: pes.reduce((a, p) => a + p.sets, 0),
            // Dauer wie auf dem Training-Tab geschätzt: Sätze × (Pause + 45 s), auf 5 min gerundet
            minutes: Math.round(pes.reduce((a, p) => a + p.sets * (p.restSeconds + 45), 0) / 60 / 5) * 5,
            when: last ? relativeDay(last.workout.startedAt) : 'noch nie',
            whenDays: last ? daysSince(last.workout.startedAt) : null,
            isNext: d.id === next?.id,
          }
        }),
      )
      activeInfo = {
        plan: active,
        days: dayRows,
        exerciseTotal,
        workouts: planWorkouts.length,
        progress,
        weeks: Math.max(1, Math.ceil((Date.now() - active.createdAt) / (7 * DAY_MS))),
      }
    }

    const others = plans
      .filter((p) => p.id !== activeId)
      .map((p) => {
        const days = allDays.filter((d) => d.planId === p.id).sort((a, b) => a.orderIndex - b.orderIndex)
        return { ...p, days }
      })
    return { active: activeInfo, others, empty: plans.length === 0 }
  }, [activeId])

  const create = async () => {
    const plan = await createPlan(name, db)
    setNewOpen(false)
    setName('')
    navigate(`/plans/${plan.id}`)
  }

  const a = data?.active

  return (
    <>
      <PageHeader
        title="Pläne"
        action={
          <div className="flex gap-2">
            <Link to="/import" className={headerButton.replace('text-muted', 'text-accent')} aria-label="Plan importieren">
              <Download className="size-5" />
            </Link>
            <button onClick={() => setNewOpen(true)} className={`${headerButton} !bg-accent !text-bg`} aria-label="Neuer Plan">
              <Plus className="size-[22px]" strokeWidth={2.6} />
            </button>
          </div>
        }
      />
      <div className="space-y-3 px-4 pb-6 tabular-nums">
        {a && (
          <section className="space-y-3 rounded-[20px] bg-surface p-4 shadow-[inset_0_0_0_1.5px_rgba(74,222,128,0.5)]">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-accent px-2.5 py-0.5 text-[11px] font-bold text-bg">AKTIV</span>
              <button onClick={() => setShareOpen(true)} className="flex h-8 items-center gap-1.5 rounded-[10px] bg-surface-2 px-2.5 text-xs font-semibold">
                <Share2 className="size-3.5" /> Teilen
              </button>
            </div>
            <Link to={`/plans/${a.plan.id}`} className="flex items-center gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-xl font-extrabold tracking-tight">{a.plan.name}</h2>
                <p className="mt-0.5 text-xs text-muted">
                  {a.days.length} {a.days.length === 1 ? 'Tag' : 'Tage'} · {a.exerciseTotal} Übungen
                  {a.plan.importedFrom && ` · von ${a.plan.importedFrom}`}
                </p>
              </div>
              <ChevronRight className="size-5 shrink-0 text-muted" />
            </Link>
            <div className="grid grid-cols-3 gap-2">
              <MiniTile icon={<ClipboardCheck />} value={String(a.workouts)} label="Einheiten" />
              <MiniTile
                icon={a.progress == null ? <Minus /> : a.progress >= 0 ? <ArrowUp strokeWidth={2.75} /> : <ArrowDown strokeWidth={2.75} />}
                value={a.progress == null ? '–' : formatDelta(a.progress)}
                label="seit Start"
                tone={a.progress == null ? undefined : a.progress >= 0 ? 'up' : 'down'}
              />
              <MiniTile icon={<Hourglass />} value={`${a.weeks} W.`} label="Laufzeit" />
            </div>
            {a.days.length > 0 && (
              <div>
                {a.days.map((d) => (
                  <Link
                    key={d.id}
                    to={`/plans/${a.plan.id}/days/${d.id}`}
                    className="flex items-center gap-2.5 border-t border-surface-2 px-0.5 py-2.5 active:bg-surface-2/40"
                  >
                    <span className="flex size-[30px] shrink-0 items-center justify-center rounded-[9px] text-[11px] font-extrabold" style={labelStyle(d.labelColor)}>
                      {dayLabel(d)}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold" style={{ color: d.labelColor ?? DEFAULT_LABEL_COLOR }}>
                        {d.name}
                      </span>
                      <span className="truncate text-[11px] text-muted">
                        {d.count} Übungen · {d.sets} Sätze{d.minutes > 0 && ` · ~${d.minutes} min`}
                      </span>
                    </span>
                    <span className={`shrink-0 text-[11px] font-semibold ${recencyClass(d.whenDays)}`}>{d.when}</span>
                    <ChevronRight className="size-4 shrink-0 text-muted" />
                  </Link>
                ))}
              </div>
            )}
          </section>
        )}

        {data && data.others.length > 0 && (
          <>
            <h3 className="mx-1 mt-1 text-xs font-semibold text-muted">{a ? 'Weitere Pläne' : 'Pläne'}</h3>
            {data.others.map((p) => (
              <Link key={p.id} to={`/plans/${p.id}`} className="flex items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 active:bg-surface-2">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-[13px] font-extrabold text-suggest">
                  {dayShortLabel(p.name)}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-semibold">{p.name}</span>
                  <span className="truncate text-[11px] text-muted">
                    {p.days.length === 0 ? 'Noch keine Trainingstage' : `${p.days.length} ${p.days.length === 1 ? 'Tag' : 'Tage'} · ${p.days.map((d) => d.name).join(' · ')}`}
                    {p.importedFrom && ` · von ${p.importedFrom}`}
                  </span>
                </span>
                <ChevronRight className="size-5 shrink-0 text-muted" />
              </Link>
            ))}
          </>
        )}

        {data?.empty && (
          <p className="px-2 py-4 text-center text-sm text-muted">
            Noch keine Pläne. Starte mit einer Vorlage, baue deinen eigenen Plan oder importiere einen Plan von deinem Trainingspartner.
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <DashedTile to="/plans/templates" icon={LayoutTemplate} title="Vorlagen" text="OK/UK, PPL, Ganzkörper" />
          <DashedTile to="/import" icon={ClipboardPaste} title="Plan importieren" text="Code, Datei oder Text, z. B. von Claude" />
        </div>

        <Link to="/exercises" className="flex items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 active:bg-surface-2">
          <span className="flex size-10 items-center justify-center rounded-xl bg-surface-2">
            <Library className="size-5 text-accent" />
          </span>
          <span className="flex-1">
            <span className="block text-[15px] font-semibold">Übungsbibliothek</span>
            <span className="block text-[11px] text-muted">{exerciseCount ?? '…'} Übungen</span>
          </span>
          <ChevronRight className="size-5 text-muted" />
        </Link>

        <Link to="/machines" className="flex items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 active:bg-surface-2">
          <span className="flex size-10 items-center justify-center rounded-xl bg-surface-2">
            <Cog className="size-5 text-accent" />
          </span>
          <span className="flex-1">
            <span className="block text-[15px] font-semibold">Gerätekatalog</span>
            <span className="block text-[11px] text-muted">Gewichtsstufen deiner Geräte</span>
          </span>
          <ChevronRight className="size-5 text-muted" />
        </Link>
      </div>

      <Sheet open={newOpen} onClose={() => setNewOpen(false)} title="Neuer Plan">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void create()
          }}
        >
          <input
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="z. B. Oberkörper / Unterkörper"
            className="mb-4 h-14 w-full rounded-xl bg-surface-2 px-4 text-base outline-none"
          />
          <button type="submit" className="h-14 w-full rounded-2xl bg-accent font-semibold text-bg">
            Plan erstellen
          </button>
        </form>
      </Sheet>
      {a && <ShareSheet planId={a.plan.id} open={shareOpen} onClose={() => setShareOpen(false)} />}
    </>
  )
}

function MiniTile({ icon, value, label, tone }: { icon: React.ReactNode; value: string; label: string; tone?: 'up' | 'down' }) {
  const color = tone === 'up' ? 'text-success' : tone === 'down' ? 'text-danger' : ''
  return (
    <div className="flex flex-col items-center rounded-xl bg-surface-2 px-1 py-2.5 text-center whitespace-nowrap">
      <div className={`flex items-center justify-center gap-1 text-[17px] leading-tight font-extrabold ${color}`}>
        <span className={`flex shrink-0 [&>svg]:size-[15px] ${color || 'text-accent'}`}>{icon}</span>
        {value}
      </div>
      <div className="mt-0.5 text-[10.5px] text-muted">{label}</div>
    </div>
  )
}

function DashedTile({ to, icon: Icon, title, text }: { to: string; icon: React.ComponentType<{ className?: string }>; title: string; text: string }) {
  return (
    <Link to={to} className="flex flex-col gap-1 rounded-2xl border-[1.5px] border-dashed border-border p-3 active:bg-surface">
      <Icon className="size-5 text-accent" />
      <span className="text-[13px] font-bold">{title}</span>
      <span className="text-[11px] text-muted">{text}</span>
    </Link>
  )
}

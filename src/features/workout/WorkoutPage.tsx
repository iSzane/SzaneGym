import { useLiveQuery } from 'dexie-react-hooks'
import {
  Armchair,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  CircleCheck,
  Dumbbell,
  Flame,
  History,
  Layers,
  Minus,
  Cog,
  MoreVertical,
  NotebookPen,
  Plus,
  Repeat,
  SkipForward,
  Target,
  Timer,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { ConfirmSheet, Sheet, SheetAction } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import { useSettings } from '@/db/settings'
import type { Exercise, Settings, WorkoutExercise, WorkoutSet } from '@/db/types'
import {
  acceptSuggestion,
  addSet,
  addWarmupSet,
  completeSet,
  reopenSet,
  discardWorkout,
  dismissSuggestion,
  exerciseHistory,
  finishWorkout,
  getExerciseSets,
  getRunningWorkout,
  lastExerciseNote,
  removeSet,
  removeWorkoutExercise,
  saveSetDraft,
  setExerciseNote,
  reorderWorkoutExercises,
  setExerciseSkipped,
} from '@/db/workouts'
import { LongPressSortable, type DragProps } from '@/components/ui/LongPressSortable'
import { StarRating, RATING_LABELS } from '@/components/ui/StarRating'
import type { PerformedSet } from '@/domain/progression'
import { displayStep, displayToKg, formatLoad, formatNumber, formatSigned, formatRepRange, formatRest, kgToDisplay } from '@/lib/format'
import { formatDelta, formatLastSets } from './formatStats'
import { NumberInput } from '@/components/ui/NumberInput'
import { useNow, useRestTimer, useWakeLock } from './restTimer'
import { RecentSessions } from './RecentSessions'
import { MachineInfoSheet } from './MachineInfoSheet'
import { SuggestionInfo } from './SuggestionInfo'
import { stepDown, stepUp } from '@/domain/machines'
import { bodyweightAt, compareSets, effectiveLoad, loadKind, minWeight, scoreMetric, setAmount, warmupPercent, type LoadKind } from '@/domain/load'
import { e1rm } from '@/domain/progression'
import { runAutoBackupIfDue } from '@/platform/autoBackup'
import { estimateWorkoutEnd } from '@/domain/workoutEta'
import { PrBadge, Trend } from './Trend'

interface Row {
  we: WorkoutExercise
  exercise: Exercise | undefined
  sets: WorkoutSet[]
  last: PerformedSet[]
  kind: LoadKind
  /** Beste Werte aller früheren Trainings (null = noch nie trainiert) – für „PR“ schon während des Trainings */
  prior: { e1rm: number; load: number } | null
  /** Notiz aus einem früheren Training dieser Übung */
  lastNote?: { note: string; at: number }
}

/** Persönliche Rekorde schon im laufenden Training: Sätze, die den bisherigen Bestwert (früher + heute) übertreffen */
function prSetIds(row: Row, bodyweight: number | undefined): Set<string> {
  const ids = new Set<string>()
  if (!row.prior || row.kind === 'time') return ids
  let bestE = row.prior.e1rm
  let bestL = row.prior.load
  const done = row.sets.filter((s) => s.setType === 'working' && s.completedAt && s.actualReps).sort((a, b) => a.completedAt! - b.completedAt!)
  for (const s of done) {
    const load = effectiveLoad(row.kind, s.actualWeight, bodyweight)
    const e = e1rm(load, s.actualReps!)
    if (load > 0 && (e > bestE + 0.001 || load > bestL + 0.001)) ids.add(s.id)
    bestE = Math.max(bestE, e)
    bestL = Math.max(bestL, load)
  }
  return ids
}

/** Absolute Veränderung: kg beim geschätzten 1RM, Wdh. bzw. Sekunden bei Körpergewicht/Halteübungen */
function formatTrendAbs(diff: number, kind: LoadKind, hasBodyweight: boolean, unit: 'kg' | 'lbs'): string {
  const metric = scoreMetric(kind, hasBodyweight)
  const v = metric === 'e1rm' ? kgToDisplay(diff, unit) : diff
  const n = formatSigned(Math.round(v * 10) / 10)
  return `${n} ${metric === 'e1rm' ? unit : metric === 'seconds' ? 's' : 'Wdh.'}`
}

/** Gesamtvergleich einer Übung wie „Leistung“ der Einheit: erledigte Sätze ggü. den gleichen Sätzen vom letzten Training */
function exerciseTrend(row: Row, bodyweight: number | undefined): { now: number; before: number; pct: number } | null {
  const sets = row.sets.filter((s) => s.setType === 'working').map((s) => (s.completedAt ? { weight: s.actualWeight, reps: s.actualReps ?? 0 } : undefined))
  return compareSets(scoreMetric(row.kind, bodyweight != null), row.kind, sets, row.last, bodyweight)
}

export function WorkoutPage() {
  const navigate = useNavigate()
  const settings = useSettings()
  const now = useNow(1000)
  const location = useLocation()
  // Aufgeklappte Übungen (null = nur die erste offene); nach dem Hinzufügen/Tauschen ist die betroffene Übung offen
  const [openIds, setOpenIds] = useState<string[] | null>(() => {
    const focus = (location.state as { focus?: string } | null)?.focus
    return focus ? [focus] : null
  })
  const [dragging, setDragging] = useState(false)
  const [finishOpen, setFinishOpen] = useState(false)
  const [discardOpen, setDiscardOpen] = useState(false)
  const [rating, setRating] = useState<number | undefined>()
  const [workoutNote, setWorkoutNote] = useState('')
  const stopRest = useRestTimer((s) => s.stop)

  const data = useLiveQuery(async () => {
    const workout = await getRunningWorkout()
    if (!workout) return null
    const wes = await db.workoutExercises.where('workoutId').equals(workout.id).sortBy('orderIndex')
    const exs = await db.exercises.bulkGet(wes.map((we) => we.exerciseId))
    const bodyweight = bodyweightAt(await db.bodyEntries.toArray(), workout.startedAt)
    const rows: Row[] = await Promise.all(
      wes.map(async (we, i) => {
        const kind = loadKind(exs[i])
        const sessions = await exerciseHistory(we.exerciseId, db, {
          before: workout.startedAt,
        })
        const all = sessions.flatMap((x) => x.sets)
        const loads = all.map((p) => effectiveLoad(kind, p.weight, bodyweight))
        return {
          we,
          exercise: exs[i],
          sets: await getExerciseSets(we.id),
          last: sessions[0]?.sets ?? [],
          kind,
          lastNote: await lastExerciseNote(we.exerciseId, workout.startedAt),
          prior: all.length
            ? {
                e1rm: Math.max(...all.map((p, k) => e1rm(loads[k]!, p.reps))),
                load: Math.max(...loads),
              }
            : null,
        }
      }),
    )
    return { workout, rows, bodyweight }
  }, [])

  useWakeLock(!!data)

  useEffect(() => {
    if (data === null) navigate('/', { replace: true })
  }, [data, navigate])

  if (!data) return null
  const { workout, rows, bodyweight } = data
  const unit = settings?.unit ?? 'kg'
  // Fertig: alle Sätze erledigt – oder angefangen und den Rest übersprungen (die übersprungenen Sätze zählen nicht)
  const isDone = (r: Row) => r.sets.length > 0 && (r.sets.every((s) => s.completedAt) || (!!r.we.skipped && r.sets.some((s) => s.completedAt)))
  // Abgeschlossen, aber mit übersprungenen Sätzen → orange statt grün
  const isPartial = (r: Row) => !!r.we.skipped && r.sets.some((s) => s.completedAt) && r.sets.some((s) => !s.completedAt)
  const isSkipped = (r: Row) => !!r.we.skipped && !r.sets.some((s) => s.completedAt)
  const firstOpen = rows.find((r) => !isDone(r) && !r.we.skipped)
  // Nur ganz übersprungene Übungen – angefangene gelten als abgeschlossen
  const skippedCount = rows.filter(isSkipped).length
  const openList = openIds ?? [(firstOpen ?? rows[rows.length - 1])?.we.id ?? '']
  const toggleOpen = (id: string) => {
    // Wer eine ganz übersprungene Übung aufklappt, will sie doch machen.
    // Angefangene bleiben übersprungen (orange) – einzelne Sätze öffnet man über ihr oranges Häkchen wieder.
    const r = rows.find((x) => x.we.id === id)
    if (!openList.includes(id) && r && isSkipped(r)) void setExerciseSkipped(id, false)
    setOpenIds(openList.includes(id) ? openList.filter((x) => x !== id) : [...openList, id])
  }
  const volume = rows.reduce(
    (a, r) =>
      a +
      (r.kind === 'time'
        ? 0
        : r.sets
            .filter((s) => s.completedAt && s.setType !== 'warmup')
            .reduce((b, s) => b + (effectiveLoad(r.kind, s.actualWeight, bodyweight) + (r.we.baseWeight ?? 0)) * (s.actualReps ?? 0), 0)),
    0,
  )
  // Übersprungene Übungen sind nicht „offen“ – sie erscheinen nur als „x übersprungen“
  const openSets = rows.reduce((a, r) => a + (r.we.skipped ? 0 : r.sets.filter((s) => !s.completedAt).length), 0)
  const doneCount = rows.filter(isDone).length
  const estimatedEnd = estimateWorkoutEnd(workout.startedAt, rows.map((r) => ({ restSeconds: r.we.restSeconds, skipped: r.we.skipped, sets: r.sets })), now)

  const onExerciseFinished = (id: string) => {
    const idx = rows.findIndex((r) => r.we.id === id)
    const next = [...rows.slice(idx + 1), ...rows.slice(0, idx)].find((r) => !isDone(r) && !r.we.skipped && r.we.id !== id)
    // Fertige Übung klappt zu, die nächste offene klappt auf
    setOpenIds([...openList.filter((x) => x !== id), ...(next ? [next.we.id] : [])])
    return !!next
  }

  const finish = async () => {
    const res = await finishWorkout(workout.id, db, {
      rating,
      notes: workoutNote,
    })
    stopRest()
    void runAutoBackupIfDue()
    if (!res) {
      toast('Kein Satz erledigt – Training verworfen')
      navigate('/', { replace: true })
      return
    }
    navigate(`/history/${res.workoutId}`, {
      replace: true,
      state: { justFinished: true, newRecords: res.newRecords },
    })
  }

  return (
    <div className="flex flex-1 flex-col tabular-nums">
      <header className="sticky top-0 z-10 bg-bg/95 px-4 pt-3 pb-2 backdrop-blur">
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => navigate('/')}
            className="flex size-11 items-center justify-center rounded-xl bg-surface text-muted"
            aria-label="Training minimieren"
          >
            <ChevronDown className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-extrabold">{workout.name}</h1>
          </div>
          <button
            onClick={() => navigate('/workout/add')}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-accent px-3.5 text-sm font-bold text-accent active:bg-accent/10"
          >
            <Plus className="size-4" /> Übung
          </button>
        </div>
        <div className="mt-2.5 flex items-center gap-2.5">
          <div className="flex h-1.5 flex-1 gap-[3px]">
            {rows.map((r) => {
              const done = r.sets.filter((s) => s.completedAt).length
              const cls = isPartial(r) ? 'bg-warn' : isDone(r) ? 'bg-accent' : done > 0 ? 'bg-accent/45' : isSkipped(r) ? 'bg-warn/50' : 'bg-surface-2'
              return <span key={r.we.id} className={`flex-1 rounded-full ${cls} ${openList.includes(r.we.id) ? 'ring-1 ring-text/40' : ''}`} />
            })}
          </div>
          <span className="text-xs font-semibold text-muted">
            {doneCount} / {rows.length}
          </span>
        </div>
      </header>

      <div className="flex-1 space-y-3 px-4 pb-32">
        <section aria-label="Zeit" className="grid grid-cols-3 divide-x divide-border rounded-2xl bg-surface py-3 text-center">
          <div>
            <div className="text-[10px] font-bold tracking-wider text-muted">START</div>
            <div className="mt-0.5 text-lg font-bold">{formatClock(workout.startedAt)} Uhr</div>
            {estimatedEnd && (
              <div className="text-[11px] font-semibold text-muted" title="Geschätzt aus den offenen Sätzen und deinem Tempo">
                Ende ca. {formatClock(estimatedEnd)}
              </div>
            )}
          </div>
          <div>
            <div className="text-[10px] font-bold tracking-wider text-muted">TRAININGSZEIT</div>
            <div className="mt-0.5 text-lg font-bold">{formatElapsed(now - workout.startedAt, true)}</div>
          </div>
          <div>
            <div className="text-[10px] font-bold tracking-wider text-muted">BEWEGT</div>
            <div className="mt-0.5 flex items-center justify-center gap-1 text-lg font-bold">
              <Dumbbell className="size-4 text-success" aria-hidden="true" />
              {formatNumber(Math.round(kgToDisplay(volume, unit)))} {unit}
            </div>
          </div>
        </section>

        <LongPressSortable
          items={rows.map((r) => ({ id: r.we.id, row: r }))}
          onReorder={(ids) => void reorderWorkoutExercises(ids)}
          onDraggingChange={setDragging}
          className="space-y-2"
          renderItem={({ row: r }, drag) => (
            <TrackItem
              status={isPartial(r) ? 'partial' : isDone(r) ? 'done' : isSkipped(r) ? 'skipped' : r === firstOpen ? 'current' : 'open'}
              last={r === rows[rows.length - 1]}
              label={r.exercise?.name ?? 'Übung'}
            >
            {!dragging && openList.includes(r.we.id) ? (
              <ExerciseCard
                key={r.we.id}
                row={r}
                bodyweight={bodyweight}
                settings={settings}
                drag={drag}
                onCollapse={() => toggleOpen(r.we.id)}
                onExerciseFinished={() => {
                  // Letzte Übung fertig → kurz das Häkchen zeigen, dann fragen: beenden oder weitermachen?
                  if (!onExerciseFinished(r.we.id)) setTimeout(() => setFinishOpen(true), 400)
                }}
                onSkip={() => {
                  void setExerciseSkipped(r.we.id, true)
                  // Letzte offene Übung übersprungen → direkt fragen, ob das Training beendet werden soll
                  if (!onExerciseFinished(r.we.id)) setFinishOpen(true)
                }}
              />
            ) : (
              <CollapsedRow
                row={r}
                index={rows.indexOf(r)}
                done={isDone(r)}
                partial={isPartial(r)}
                skipped={isSkipped(r)}
                bodyweight={bodyweight}
                unit={unit}
                drag={drag}
                onOpen={() => toggleOpen(r.we.id)}
              />
            )}
            </TrackItem>
          )
          }
        />

        <div className="flex justify-center pt-3">
          <button onClick={() => setFinishOpen(true)} className="h-12 rounded-xl border border-accent px-8 text-base font-bold text-accent active:bg-accent/10">
            Training beenden
          </button>
        </div>
      </div>

      {settings?.showRestTimer && <RestBar />}

      <Sheet open={finishOpen} onClose={() => setFinishOpen(false)} title="Training beenden?">
        <div className="mb-5 space-y-1.5">
          {openSets > 0 ? (
            <p className="flex items-center gap-2 font-semibold text-danger">
              <TriangleAlert className="size-5 shrink-0" />
              <span>{`Noch ${openSets} ${openSets === 1 ? 'offener Satz' : 'offene Sätze'} – ${openSets === 1 ? 'er wird' : 'sie werden'} nicht gespeichert.`}</span>
            </p>
          ) : (
            <p className="text-muted">Alle Sätze erledigt. Stark! 💪</p>
          )}
          {skippedCount > 0 && <p className="text-muted">{`${skippedCount} ${skippedCount === 1 ? 'Übung wurde' : 'Übungen wurden'} übersprungen.`}</p>}
        </div>
        <div className="mb-4 rounded-2xl bg-surface-2 p-3">
          <p className="text-sm font-semibold">Wie war das Training?</p>
          <div className="mt-1 flex items-center justify-between">
            <StarRating value={rating} onChange={setRating} />
            <span className="text-sm font-semibold text-warn">{rating ? RATING_LABELS[rating] : ''}</span>
          </div>
          <textarea
            value={workoutNote}
            onChange={(e) => setWorkoutNote(e.target.value)}
            placeholder={rating ? 'Warum? Notiz zum Training (optional)' : 'Notiz zum Training (optional)'}
            rows={2}
            maxLength={500}
            className="mt-2 w-full rounded-xl bg-surface p-3 text-base outline-none"
          />
        </div>
        <button onClick={() => void finish()} className="mb-2 h-14 w-full rounded-2xl bg-accent text-base font-bold text-bg">
          Training beenden
        </button>
        <button onClick={() => setFinishOpen(false)} className="mb-1 h-12 w-full rounded-xl bg-surface-2 font-semibold">
          Weiter trainieren
        </button>
        <button
          onClick={() => {
            setFinishOpen(false)
            setDiscardOpen(true)
          }}
          className="h-12 w-full rounded-xl text-warn"
        >
          Training verwerfen
        </button>
      </Sheet>
      <ConfirmSheet
        open={discardOpen}
        title="Training verwerfen?"
        text="Alle Sätze dieses Trainings werden gelöscht."
        confirmLabel="Verwerfen"
        danger
        onClose={() => setDiscardOpen(false)}
        onConfirm={async () => {
          await discardWorkout(workout.id)
          stopRest()
          navigate('/', { replace: true })
        }}
      />
    </div>
  )
}

type TrackStatus = 'done' | 'partial' | 'skipped' | 'current' | 'open'
const TRACK_LABEL: Record<TrackStatus, string> = { done: 'erledigt', partial: 'erledigt, Sätze übersprungen', skipped: 'übersprungen', current: 'als Nächstes', open: 'offen' }

/** Strang links neben den Übungen: Knoten mit Status, Linie bis zur nächsten Übung (grün/orange = schon geschafft) */
function TrackItem({ status, last, label, children }: { status: TrackStatus; last: boolean; label: string; children: ReactNode }) {
  const node =
    status === 'done'
      ? 'bg-accent text-bg'
      : status === 'partial'
        ? 'bg-warn text-bg'
        : status === 'skipped'
          ? 'border border-border bg-bg text-muted'
          : status === 'current'
            ? 'border-2 border-accent bg-bg'
            : 'border-2 border-border bg-bg'
  const line = status === 'done' ? 'bg-accent' : status === 'partial' ? 'bg-warn' : 'bg-border'
  return (
    <div className="relative pl-7">
      {/* Linie: von der Mitte dieses Knotens bis zur Mitte des nächsten (Abstand zwischen den Karten: 8 px) */}
      {!last && <span aria-hidden="true" className={`absolute top-[23px] -bottom-[31px] left-[9px] w-0.5 ${line}`} />}
      <span
        role="img"
        aria-label={`${label}: ${TRACK_LABEL[status]}`}
        className={`absolute top-[13px] left-0 z-[1] flex size-5 items-center justify-center rounded-full ${node}`}
      >
        {(status === 'done' || status === 'partial') && <Check className="size-3" strokeWidth={3.5} />}
        {status === 'skipped' && <SkipForward className="size-2.5" />}
        {status === 'current' && <span className="size-2 rounded-full bg-accent" />}
      </span>
      {children}
    </div>
  )
}

function CollapsedRow({
  row: r,
  index,
  done,
  partial,
  skipped,
  bodyweight,
  unit,
  drag,
  onOpen,
}: {
  row: Row
  index: number
  done: boolean
  /** Abgeschlossen, Rest-Sätze übersprungen */
  partial: boolean
  skipped: boolean
  bodyweight: number | undefined
  unit: Settings['unit']
  drag: DragProps
  onOpen: () => void
}) {
  const t = exerciseTrend(r, bodyweight)
  const hasPr = prSetIds(r, bodyweight).size > 0
  const doneSets = r.sets.filter((x) => x.setType === 'working' && x.completedAt)
  const name = r.exercise?.name ?? '?'
  const badge = (
    <span
      className={`flex size-[22px] shrink-0 items-center justify-center rounded-md text-[11px] font-extrabold ${partial ? 'bg-warn/20 text-warn' : done ? 'bg-accent/20 text-accent' : 'bg-surface-2 text-muted'}`}
    >
      {done ? <Check className="size-3.5" strokeWidth={3} /> : skipped ? <SkipForward className="size-3.5" /> : index + 1}
    </span>
  )
  const chevron = <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden="true" />
  // Noch nichts erledigt: nur der Name
  if (doneSets.length === 0) {
    return (
      <button {...drag} onClick={onOpen} className="flex w-full items-center gap-2.5 rounded-xl bg-surface px-3 py-2.5 text-left active:bg-surface-2">
        {badge}
        <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${skipped ? 'text-muted' : ''}`}>{name}</span>
        {skipped && <span className="shrink-0 text-xs font-semibold text-warn">Übersprungen</span>}
        {chevron}
      </button>
    )
  }
  const vol = r.kind === 'time' ? 0 : doneSets.reduce((a, x) => a + setAmount(r.kind, x.actualWeight, x.actualReps ?? 0, bodyweight), 0)
  const better = t ? t.now > t.before : undefined
  const changed = !!t && Math.abs(t.now - t.before) >= 0.005
  const tone = !changed ? 'text-muted' : better ? 'text-success' : 'text-danger'
  return (
    <button {...drag} onClick={onOpen} className="w-full space-y-2.5 rounded-xl bg-surface px-3 py-2.5 text-left active:bg-surface-2">
      <span className="flex items-center gap-2.5">
        {badge}
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
        {hasPr && <PrBadge />}
        {chevron}
      </span>
      <span className="grid grid-cols-3 gap-2 text-xs">
        <span className={`flex items-center gap-1.5 font-bold ${tone}`}>
          {changed ? <Trend now={t!.now} before={t!.before} className="size-4" /> : <Minus className="size-4" />}
          {t ? (
            <span className="flex flex-col leading-tight">
              <span>{changed ? formatDelta(t.pct) : '±0 %'}</span>
              {changed && <span className="text-[10px] font-semibold opacity-80">{formatTrendAbs(t.now - t.before, r.kind, bodyweight != null, unit)}</span>}
            </span>
          ) : (
            <span>neu</span>
          )}
        </span>
        <span className="flex items-center justify-center gap-1.5 font-bold text-accent">
          <Dumbbell className="size-4" />
          {r.kind === 'time' ? '–' : `${formatNumber(Math.round(kgToDisplay(vol, unit)))} ${unit}`}
        </span>
        <span className={`flex items-center justify-end gap-1.5 font-bold ${partial ? 'text-warn' : 'text-muted'}`} title={partial ? 'Rest-Sätze übersprungen' : undefined}>
          <Layers className="size-4" />
          {doneSets.length}/{r.sets.filter((x) => x.setType === 'working').length} Sätze
        </span>
      </span>
    </button>
  )
}

function ExerciseCard({
  row,
  bodyweight,
  settings,
  drag,
  onCollapse,
  onExerciseFinished,
  onSkip,
}: {
  row: Row
  bodyweight: number | undefined
  settings: Settings | undefined
  drag: DragProps
  onCollapse: () => void
  onExerciseFinished: () => void
  onSkip: () => void
}) {
  const { we, exercise, sets, last, kind } = row
  const unit = settings?.unit ?? 'kg'
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [machineOpen, setMachineOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const startRest = useRestTimer((s) => s.start)
  const navigate = useNavigate()
  const untouched = sets.every((s) => !s.completedAt)
  // Angefangen und Rest übersprungen: offene Sätze sind „übersprungen“ (orange abgehakt), kein aktiver Satz
  const skippedRest = !!we.skipped && sets.some((s) => s.completedAt)
  const active = sets.find((s) => s.id === selectedId) ?? (skippedRest ? undefined : sets.find((s) => !s.completedAt))
  const workingTarget = sets.find((s) => s.setType === 'working')?.targetWeight
  const w = (kg: number | undefined) => formatLoad(kind, kg, unit)
  let workingNo = 0

  const trend = exerciseTrend(row, bodyweight)
  const seat = useLiveQuery(async () => (we.machineId ? (await db.machines.get(we.machineId))?.seatHeight?.trim() : undefined), [we.machineId])
  // Mehr Arbeitssätze beim letzten Mal als heute: die Tabelle zeigt sie nicht, also extra nennen
  const extraLast = last.slice(sets.filter((s) => s.setType === 'working').length)
  const prIds = prSetIds(row, bodyweight)
  const lastText = last.length ? formatLastSets(last, unit, kind) : null
  const showBanner = we.suggestionType === 'weight_up' || we.suggestionType === 'weight_down'
  const up = we.suggestionType === 'weight_up'
  // Hinweis in der blauen Leiste, wenn es keinen Gewichtsvorschlag gibt
  const repsHint = kind === 'time' ? 'Zeit steigern' : 'Wdh. steigern'
  const barText = showBanner
    ? null
    : !lastText
      ? we.estimatedStart
        ? 'Startgewicht geschätzt – taste dich heran'
        : kind === 'weight'
          ? 'Erstes Mal – taste dich ans Arbeitsgewicht heran'
          : 'Erstes Mal – schau, was geht'
      : we.suggestionType === 'reps_up'
        ? repsHint
        : we.suggestionType === 'hold'
          ? 'Gewicht halten'
          : null
  // Bei Körpergewicht heißt „Gewicht erhöhen“ je nach Vorzeichen: weniger Unterstützung bzw. mehr Zusatzgewicht
  const changeText =
    kind === 'bodyweight'
      ? up
        ? (we.suggestionWeight ?? 0) <= 0
          ? 'Weniger Unterstützung'
          : 'Mehr Zusatzgewicht'
        : (we.previousWeight ?? 0) <= 0
          ? 'Mehr Unterstützung'
          : 'Weniger Zusatzgewicht'
      : `Gewicht ${up ? 'erhöhen' : 'senken'}`

  // Aktuelle Eingabe des geöffneten Satzes – das Häkchen in der Zeile übernimmt sie
  const valuesRef = useRef<{ weight: number | undefined; reps: number; rir: number | undefined }>({ weight: undefined, reps: 0, rir: undefined })
  const toggleSet = (s: WorkoutSet) => {
    if (s.completedAt) {
      // Häkchen entfernen: Satz wird wieder bearbeitbar
      void reopenSet(s.id)
      setSelectedId(s.id)
    } else if (s === active) {
      const v = valuesRef.current
      void onComplete(s, v.weight, v.reps, v.rir)
    } else {
      // Direkt abgehakt, ohne den Satz zu öffnen: eigene Eingabe von vorhin, sonst das Ziel
      void onComplete(s, kind === 'time' ? undefined : (s.draftWeight ?? s.targetWeight), s.draftReps ?? s.targetReps ?? 0, s.draftRir)
    }
  }

  const onComplete = async (set: WorkoutSet, weight: number | undefined, reps: number, rir: number | undefined) => {
    // Gewichtsübung ohne eingetragenes Gewicht: nicht still mit 0 kg speichern – das verfälscht alle späteren Vorschläge
    if (kind === 'weight' && set.setType !== 'warmup' && weight == null) {
      toast('Trag zuerst das Gewicht ein (0 geht auch).')
      setSelectedId(set.id)
      return
    }
    const wasDone = !!set.completedAt
    // Rekord schon beim Abhaken melden (die Übung klappt nach dem letzten Satz ggf. gleich zu)
    const wouldBePr =
      !wasDone &&
      set.setType === 'working' &&
      prSetIds({ ...row, sets: sets.map((s) => (s.id === set.id ? { ...s, actualWeight: weight, actualReps: reps, completedAt: Date.now() } : s)) }, bodyweight).has(set.id)
    await completeSet(set.id, { weight, reps, rir })
    if (wouldBePr) toast('🏆 Neuer persönlicher Rekord!')
    setSelectedId(null)
    // Nur korrigiert: keine neue Pause, nicht zur nächsten Übung springen
    if (wasDone) return
    // Aus der Datenbank lesen: bei schnellem Abhaken ist der vorige Haken in `sets` evtl. noch nicht angekommen
    const remaining = (await getExerciseSets(we.id)).filter((s) => !s.completedAt)
    if (settings?.showRestTimer) startRest(set.setType === 'warmup' ? 60 : (we.restSeconds ?? 120))
    if (remaining.length === 0) onExerciseFinished()
  }

  return (
    <section className="space-y-2.5 rounded-[20px] bg-surface p-3.5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1" {...drag}>
          {/* Tipp auf Titel/Untertitel klappt die Übung zu */}
          <div
            onClick={onCollapse}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => e.key === 'Enter' && onCollapse()}
            aria-label="Übung zuklappen"
            className="flex cursor-pointer items-start gap-2"
          >
            <h2 className="min-w-0 flex-1 text-[19px] leading-tight font-extrabold tracking-tight">{exercise?.name ?? 'Übung'}</h2>
            {trend && Math.abs(trend.now - trend.before) >= 0.005 && (
              <span className={`flex h-9 shrink-0 items-center gap-0.5 text-[13px] font-bold ${trend.now > trend.before ? 'text-success' : 'text-danger'}`}>
                <Trend now={trend.now} before={trend.before} className="size-4" />
                {formatDelta(trend.pct)}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-3.5 text-[13px] text-text/80">
            <span className="shrink-0" aria-label={kind === 'time' ? undefined : `${formatRepRange(kind, we.repMin ?? 0, we.repMax ?? 0)} Wiederholungen`}>
              {formatRepRange(kind, we.repMin ?? 0, we.repMax ?? 0)}
              {kind === 'time' ? '' : 'x'}
            </span>
            {seat && (
              <button onClick={() => setMachineOpen(true)} className="-m-2 flex min-w-0 items-center gap-1 p-2" aria-label={`Sitzhöhe ${seat} – Gerät öffnen`}>
                <Armchair className="size-4 shrink-0 text-muted" />
                <span className="truncate">{seat}</span>
              </button>
            )}
          </div>
          {we.notes && <p className="mt-1 text-xs text-text/80">📝 {we.notes}</p>}
          {we.note ? (
            <button
              onClick={() => {
                setNoteDraft(we.note ?? '')
                setNoteOpen(true)
              }}
              className="mt-1 block w-full text-left text-xs text-warn"
            >
              ✏️ {we.note}
            </button>
          ) : (
            row.lastNote && (
              <button
                onClick={() => {
                  setNoteDraft('')
                  setNoteOpen(true)
                }}
                className="mt-1 block w-full text-left text-xs text-muted"
              >
                Letzte Notiz (
                {new Date(row.lastNote.at).toLocaleDateString('de-DE', {
                  day: 'numeric',
                  month: 'short',
                })}
                ): {row.lastNote.note}
              </button>
            )
          )}
        </div>
        <button
          onClick={() => setHistoryOpen(!historyOpen)}
          aria-pressed={historyOpen}
          className={`flex size-9 items-center justify-center rounded-lg ${historyOpen ? 'bg-text text-bg' : 'bg-surface-2 text-muted'}`}
          aria-label="Letzte Trainings dieser Übung"
        >
          <History className="size-[18px]" />
        </button>
        <button
          onClick={() => setMenuOpen(true)}
          className="flex size-9 items-center justify-center rounded-lg bg-surface-2 text-muted"
          aria-label="Übungsmenü"
        >
          <MoreVertical className="size-[18px]" />
        </button>
      </div>

      {historyOpen && (
        <div className="rounded-xl bg-surface-2 px-3 py-1.5">
          <div className="pt-1 text-[10px] font-bold tracking-wider text-muted">LETZTE TRAININGS</div>
          <RecentSessions exerciseId={we.exerciseId} unit={unit} />
        </div>
      )}

      {(showBanner || barText) && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-suggest/35 bg-suggest/12 px-3 py-2">
          {we.suggestionType === 'weight_down' ? (
            <ArrowDown className="size-5 shrink-0 text-suggest" strokeWidth={2.5} />
          ) : we.suggestionType === 'hold' ? (
            <Minus className="size-5 shrink-0 text-suggest" strokeWidth={2.5} />
          ) : we.suggestionType ? (
            <ArrowUp className="size-5 shrink-0 text-suggest" strokeWidth={2.5} />
          ) : (
            <Target className="size-5 shrink-0 text-suggest" strokeWidth={2.5} />
          )}
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-blue-300">
              {showBanner
                ? we.suggestionAccepted === false
                  ? `Bei ${formatLoad(kind, we.previousWeight, unit)} bleiben`
                  : `${changeText}: ${formatLoad(kind, we.suggestionWeight, unit)}`
                : barText}
            </div>
            {we.suggestionType === 'weight_down' && <div className="truncate text-[11px] text-muted">Technik/Erholung prüfen</div>}
          </div>
          {we.suggestionType && (lastText || showBanner) && (
            <SuggestionInfo
              name={exercise?.name ?? 'Übung'}
              type={we.suggestionType}
              reason={we.suggestionReason}
              kind={kind}
              unit={unit}
              next={showBanner ? we.suggestionWeight : undefined}
            />
          )}
          {showBanner &&
            (we.suggestionAccepted === false ? (
              <button onClick={() => void acceptSuggestion(we.id)} className="rounded-lg bg-suggest px-2.5 py-1.5 text-xs font-bold text-bg">
                Übernehmen
              </button>
            ) : (
              <button
                onClick={() => void dismissSuggestion(we.id)}
                className="flex size-8 items-center justify-center rounded-lg text-muted"
                aria-label="Vorschlag verwerfen"
              >
                <X className="size-4" />
              </button>
            ))}
        </div>
      )}

      <div className="grid grid-cols-[20px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_32px] items-center gap-1 px-1 text-[10px] font-bold tracking-wider text-muted">
        <span>#</span>
        <span>LETZT</span>
        <span className="flex items-center gap-1 text-suggest">
          <Target className="size-3" aria-hidden="true" />
          ZIEL
        </span>
        <span className="flex items-center gap-1">
          <CircleCheck className="size-3" aria-hidden="true" />
          ERGEBNIS
        </span>
        <span />
      </div>

      <div className="space-y-1">
        {sets.map((s) => {
          const label = s.setType === 'warmup' ? 'W' : String(++workingNo)
          const warm = s.setType === 'warmup'
          // Letztes Training: der gleiche Arbeitssatz (1., 2., …)
          const prev = warm ? undefined : last[workingNo - 1]
          // Aufwärmsatz: Anteil am Arbeitsgewicht statt „letztes Mal“
          const pct = warm ? warmupPercent(s.targetWeight, workingTarget, kind, we.baseWeight) : undefined
          const prevText = prev ? (kind === 'time' ? `${prev.reps} s` : `${w(prev.weight)} × ${prev.reps}`) : '–'
          const target = kind === 'time' ? `${s.targetReps ?? '–'} s` : `${w(s.targetWeight)} × ${s.targetReps ?? '–'}`
          const done = !!s.completedAt
          const isActive = s === active
          const skippedSet = !done && skippedRest
          // Nur was sich ggü. dem gleichen Satz vom letzten Mal geändert hat, wird eingefärbt;
          // Wdh. zählen nur bei gleichem Gewicht (mehr Gewicht mit weniger Wdh. ist keine Verschlechterung)
          const cmp = (a: number, b: number) => (a > b + 0.001 ? 'text-success' : a < b - 0.001 ? 'text-danger' : '')
          const sameWeight = !!prev && (kind === 'time' || Math.abs((s.actualWeight ?? 0) - prev.weight) < 0.001)
          const weightCls = done && prev && kind !== 'time' ? cmp(s.actualWeight ?? 0, prev.weight) : ''
          const hit = s.targetReps == null ? undefined : (s.actualReps ?? 0) >= s.targetReps
          const repsCls =
            !done || warm ? '' : prev ? (sameWeight ? cmp(s.actualReps ?? 0, prev.reps) : '') : hit === undefined ? '' : hit ? 'text-success' : 'text-warn'
          return (
            <div key={s.id} className={isActive ? 'rounded-2xl bg-surface-2 p-1 shadow-[inset_0_0_0_1.5px_var(--color-accent)]' : ''}>
              <div className="flex items-center gap-1 px-1 py-1.5">
                <button
                  onClick={() => setSelectedId(isActive ? null : s.id)}
                  disabled={done || skippedSet}
                  className="grid min-w-0 flex-1 grid-cols-[20px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)] items-center gap-1 rounded-xl text-left"
                  aria-label={`Satz ${label}`}
                >
                  <span className={`text-[13px] font-bold ${warm ? 'text-accent' : ''}`}>
                    {warm ? <Flame className="size-4" aria-label="Aufwärmsatz" /> : label}
                  </span>
                  <span className="truncate text-[12px] text-text/80">{warm ? pct != null && <span className="text-muted" aria-label={`${pct} % des Arbeitsgewichts`}>{pct} %</span> : prevText}</span>
                  <span className="truncate text-[12px] font-semibold text-suggest">{target}</span>
                  <span className="flex min-w-0 items-center gap-1 text-[14px] font-bold">
                    {done ? (
                      <>
                        <span className="truncate">
                          {kind !== 'time' && <span className={weightCls}>{w(s.actualWeight)}</span>}
                          {kind !== 'time' && ' × '}
                          <span className={repsCls}>{kind === 'time' ? `${s.actualReps} s` : s.actualReps}</span>
                          {s.rir != null && <span className="ml-1 text-[10px] font-semibold text-muted">@{s.rir}</span>}
                        </span>
                        {prIds.has(s.id) && <PrBadge />}
                      </>
                    ) : skippedSet ? (
                      <span className="text-[12px] font-semibold text-warn">übersprungen</span>
                    ) : !isActive && (s.draftWeight != null || s.draftReps != null) ? (
                      // Eingetragen, aber noch nicht abgehakt: blass anzeigen, damit man sieht, dass es gemerkt ist
                      <span className="truncate text-muted" aria-label="Eingetragen, noch nicht abgehakt">
                        {kind === 'time'
                          ? `${s.draftReps ?? s.targetReps ?? '–'} s`
                          : `${w(s.draftWeight ?? s.targetWeight)} × ${s.draftReps ?? s.targetReps ?? '–'}`}
                      </span>
                    ) : (
                      <span className="text-muted">–</span>
                    )}
                  </span>
                </button>
                <button
                  onClick={() => {
                    if (!skippedSet) return toggleSet(s)
                    // Übersprungenen Satz doch machen: Übung gilt nicht mehr als übersprungen
                    void setExerciseSkipped(we.id, false)
                    setSelectedId(s.id)
                  }}
                  className={`flex size-8 shrink-0 items-center justify-center rounded-[10px] ${skippedSet ? 'bg-warn text-bg' : done ? (warm ? 'bg-surface-2 text-muted' : 'bg-accent text-bg') : 'border border-border text-transparent active:bg-border'}`}
                  aria-label={skippedSet ? `Satz ${label} übersprungen – wieder öffnen` : done ? `Satz ${label} wieder öffnen` : `Satz ${label} erledigt`}
                  aria-pressed={done || skippedSet}
                >
                  <Check className="size-4" strokeWidth={3} />
                </button>
              </div>
              {isActive && !done && (
                <ActiveSetRow
                  key={`${s.id}:${s.targetWeight}:${s.targetReps}`}
                  set={s}
                  step={displayStep(we.weightStep || 2.5, unit)}
                  stack={we.weightSteps}
                  unit={unit}
                  kind={kind}
                  showRir={settings?.showRir ?? false}
                  inputMode={settings?.inputMode ?? 'keyboard'}
                  valuesRef={valuesRef}
                />
              )}
            </div>
          )
        })}
      </div>

      {extraLast.length > 0 && (
        <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">
          <span className="font-semibold text-text">
            Letztes Mal +{extraLast.length} {extraLast.length === 1 ? 'weiterer Satz' : 'weitere Sätze'}:
          </span>{' '}
          {extraLast.map((p) => (kind === 'time' ? `${p.reps} s` : `${w(p.weight)} × ${p.reps}`)).join(' · ')}
        </p>
      )}

      {!active && (
        <button
          onClick={() => void addSet(we.id)}
          className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-sm font-semibold text-muted"
        >
          <Plus className="size-4" /> Satz hinzufügen
        </button>
      )}

      <Sheet open={noteOpen} onClose={() => setNoteOpen(false)} title="Notiz">
        <p className="mb-2 text-sm text-muted">{exercise?.name} – gilt nur für dieses Training und erscheint beim nächsten Mal als Erinnerung.</p>
        <textarea
          value={noteDraft}
          onChange={(e) => setNoteDraft(e.target.value)}
          placeholder="z. B. Schulter zwickt, Sitz Stufe 4"
          rows={3}
          maxLength={300}
          autoFocus
          className="mb-3 w-full rounded-xl bg-surface-2 p-3 text-base outline-none"
        />
        <button
          onClick={async () => {
            await setExerciseNote(we.id, noteDraft)
            setNoteOpen(false)
          }}
          className="h-14 w-full rounded-2xl bg-accent text-base font-bold text-bg"
        >
          Speichern
        </button>
      </Sheet>

      {we.machineId && <MachineInfoSheet open={machineOpen} onClose={() => setMachineOpen(false)} machineId={we.machineId} currentWeight={sets.find((x) => x.setType === 'working')?.targetWeight} unit={unit} />}

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={exercise?.name ?? 'Übung'}>
        <SheetAction
          icon={NotebookPen}
          iconClassName="text-suggest"
          label={we.note ? 'Notiz bearbeiten' : 'Notiz hinzufügen'}
          onClick={() => {
            setMenuOpen(false)
            setNoteDraft(we.note ?? '')
            setNoteOpen(true)
          }}
        />
        {we.machineId && (
          <SheetAction
            icon={Cog}
            label="Gerät & Sitzhöhe"
            onClick={() => {
              setMenuOpen(false)
              setMachineOpen(true)
            }}
          />
        )}
        <SheetAction
          icon={Plus}
          iconClassName="text-accent"
          label="Satz hinzufügen"
          onClick={() => {
            setMenuOpen(false)
            void addSet(we.id)
          }}
        />
        {sets.some((s) => !s.completedAt && s.setType !== 'warmup') && (
          <SheetAction
            icon={Trash2}
            iconClassName="text-danger"
            label="Satz entfernen"
            onClick={() => {
              setMenuOpen(false)
              const open = sets.filter((s) => !s.completedAt && s.setType !== 'warmup')
              void removeSet(open[open.length - 1]!.id)
            }}
          />
        )}
        <SheetAction
          icon={Flame}
          iconClassName="text-accent"
          label="Aufwärmsatz hinzufügen"
          onClick={() => {
            setMenuOpen(false)
            void addWarmupSet(we.id)
          }}
        />
        {sets.some((s) => !s.completedAt && s.setType === 'warmup') && (
          <SheetAction
            icon={Trash2}
            iconClassName="text-danger"
            label="Aufwärmsatz entfernen"
            onClick={() => {
              setMenuOpen(false)
              const open = sets.filter((s) => !s.completedAt && s.setType === 'warmup')
              void removeSet(open[open.length - 1]!.id)
            }}
          />
        )}
        {untouched && (
          <SheetAction
            icon={Repeat}
            iconClassName="text-suggest"
            label="Übung tauschen"
            onClick={() => {
              setMenuOpen(false)
              navigate(`/workout/add?swap=${we.id}`)
            }}
          />
        )}
        <SheetAction
          icon={SkipForward}
          iconClassName="text-warn"
          label="Übung überspringen"
          onClick={() => {
            setMenuOpen(false)
            onSkip()
          }}
        />
        {untouched && (
          <SheetAction
            icon={Trash2}
            label="Übung entfernen"
            danger
            onClick={() => {
              setMenuOpen(false)
              void removeWorkoutExercise(we.id).then(onExerciseFinished)
            }}
          />
        )}
        {exercise?.cue && <p className="mt-3 px-2 text-sm text-muted">💡 {exercise.cue}</p>}
      </Sheet>
    </section>
  )
}

function ActiveSetRow({
  set,
  step,
  stack,
  unit,
  kind,
  showRir,
  inputMode,
  valuesRef,
}: {
  set: WorkoutSet
  step: number
  /** Gewichtsstufen des Geräts (kg) – +/− springt dann auf die nächste echte Stufe */
  stack?: number[]
  unit: Settings['unit']
  kind: LoadKind
  showRir: boolean
  inputMode: Settings['inputMode']
  valuesRef: { current: { weight: number | undefined; reps: number; rir: number | undefined } }
}) {
  // Vorrang: Ergebnis (beim Korrigieren) → eigene Eingabe in diesem Satz → Ziel
  const [weight, setWeightState] = useState(set.actualWeight ?? set.draftWeight ?? set.targetWeight ?? 0)
  // Noch kein Gewicht bekannt (erstes Mal, kein Vorschlag): erst nach einer Eingabe gilt der Wert – auch eine bewusste 0
  const [weightSet, setWeightSet] = useState(set.actualWeight != null || set.draftWeight != null || set.targetWeight != null)
  // Jede Eingabe wird sofort beim Satz gemerkt – wechselt man zu einem anderen Satz, bleibt sie stehen
  const setWeight = (v: number) => {
    setWeightSet(true)
    setWeightState(v)
    void saveSetDraft(set.id, { weight: v })
  }
  const [reps, setRepsState] = useState(set.actualReps ?? set.draftReps ?? set.targetReps ?? 8)
  const setReps = (v: number) => {
    setRepsState(v)
    void saveSetDraft(set.id, { reps: v })
  }
  const [rir, setRirState] = useState<number | undefined>(set.rir ?? set.draftRir)
  const setRir = (v: number | undefined) => {
    setRirState(v)
    void saveSetDraft(set.id, { rir: v ?? null })
  }
  const minDisplay = kgToDisplay(minWeight(kind), unit)
  const round = (n: number) => Math.max(minDisplay, Math.round(n * 100) / 100)
  const repStep = kind === 'time' ? 5 : 1
  const display = kgToDisplay(weight, unit)
  // Körpergewicht: 0 = nur Körpergewicht, + = Zusatzgewicht, − = Unterstützung (Antippen wechselt das Vorzeichen)
  const bwLabel = display === 0 ? 'NUR KG' : display > 0 ? `+ ${unit.toUpperCase()} ZUSATZ` : `${unit.toUpperCase()} UNTERST.`
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [])

  valuesRef.current = { weight: kind === 'time' || (kind === 'weight' && !weightSet) ? undefined : weight, reps, rir }
  // Gerät mit Stufen: +/− springt nur zwischen echten Stufen; am Ende des Stacks bleibt das Gewicht stehen
  const realStack = stack && stack.length > 1 ? stack : undefined
  const stackOr = (move: (w: number[], x: number) => number | undefined, edge: string, free: number): number => {
    if (!realStack) return free
    const next = move(realStack, weight)
    if (next == null) toast(edge)
    return next ?? weight
  }
  const showButtons = inputMode !== 'keyboard'
  const btn = 'flex size-10 shrink-0 items-center justify-center rounded-xl bg-border text-xl font-semibold active:bg-muted/40'
  return (
    <div ref={ref} className="space-y-2.5 px-1 pt-1 pb-1.5">
      <div className="flex items-center gap-2">
        {kind !== 'time' && (
          <div className="flex flex-1 items-center justify-between rounded-xl bg-surface px-1 py-1" role="group" aria-label="Gewicht">
            {showButtons && (
              <button className={btn} onClick={() => setWeight(stackOr(stepDown, 'Niedrigste Stufe des Geräts', displayToKg(round(display - step), unit)))} aria-label="Gewicht verringern">
                −
              </button>
            )}
            <span className="flex flex-col items-center leading-none">
              <NumberInput
                label="Gewicht"
                decimal
                min={minDisplay}
                max={1000}
                value={display}
                onChange={(v) => setWeight(displayToKg(v, unit))}
                reportSame={kind === 'weight'}
                className="h-7 w-16 text-xl font-extrabold"
              />
              {kind === 'bodyweight' ? (
                <button
                  type="button"
                  onClick={() => setWeight(-weight)}
                  disabled={display === 0}
                  className="mt-0.5 text-[10px] font-bold tracking-tight whitespace-nowrap text-muted"
                  aria-label="Zusatz bzw. Unterstützung umschalten"
                >
                  {bwLabel}
                </button>
              ) : (
                <span className="mt-0.5 text-[10px] font-bold text-muted">{unit.toUpperCase()}</span>
              )}
            </span>
            {showButtons && (
              <button className={btn} onClick={() => setWeight(stackOr(stepUp, 'Höchste Stufe des Geräts', displayToKg(round(display + step), unit)))} aria-label="Gewicht erhöhen">
                +
              </button>
            )}
          </div>
        )}
        <div className="flex flex-1 items-center justify-between rounded-xl bg-surface px-1 py-1" role="group" aria-label="Wiederholungen">
          {showButtons && (
            <button
              className={btn}
              onClick={() => setReps(Math.max(0, reps - repStep))}
              aria-label={kind === 'time' ? 'Sekunden verringern' : 'Wiederholungen verringern'}
            >
              −
            </button>
          )}
          <span className="flex flex-col items-center leading-none">
            <NumberInput
              label={kind === 'time' ? 'Sekunden' : 'Wiederholungen'}
              max={kind === 'time' ? 3600 : 100}
              value={reps}
              onChange={setReps}
              className="h-7 w-12 text-xl font-extrabold"
            />
            <span className="mt-0.5 text-[10px] font-bold text-muted">{kind === 'time' ? 'SEK' : 'WDH'}</span>
          </span>
          {showButtons && (
            <button className={btn} onClick={() => setReps(reps + repStep)} aria-label={kind === 'time' ? 'Sekunden erhöhen' : 'Wiederholungen erhöhen'}>
              +
            </button>
          )}
        </div>
      </div>
      {showRir && set.setType !== 'warmup' && (
        <div className="flex items-center gap-1.5">
          <span className="w-12 pl-1 text-[11px] font-bold tracking-wider text-muted">RIR</span>
          {[0, 1, 2, 3].map((v) => (
            <button
              key={v}
              onClick={() => setRir(rir === v ? undefined : v)}
              className={`h-[34px] flex-1 rounded-[10px] text-[13px] font-bold ${rir === v ? 'bg-text text-bg' : 'bg-surface text-muted'}`}
            >
              {v === 3 ? '3+' : v}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function RestBar() {
  const { endsAt, total, add, stop } = useRestTimer()
  const now = useNow(250)
  const fired = useRef<number | null>(null)
  const remaining = endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0

  useEffect(() => {
    if (endsAt && remaining === 0 && fired.current !== endsAt) {
      fired.current = endsAt
      stop()
    }
  }, [endsAt, remaining, stop])

  if (!endsAt) return null
  const pct = total > 0 ? Math.min(100, (remaining / total) * 100) : 0
  const btn = 'h-10 rounded-[10px] bg-border px-2.5 text-[13px] font-bold active:bg-muted/40'
  return (
    <div className="pb-safe fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg px-3 pb-3">
      <div className="flex items-center gap-2.5 rounded-[18px] bg-surface-2 px-3 py-2.5 shadow-[0_-8px_24px_rgba(0,0,0,0.35)]">
        <div
          className="flex size-12 shrink-0 items-center justify-center rounded-full"
          style={{
            background: `conic-gradient(var(--color-accent) 0 ${pct}%, var(--color-border) ${pct}% 100%)`,
          }}
        >
          <span className="flex size-[38px] items-center justify-center rounded-full bg-surface-2">
            <Timer className="size-[18px] text-accent" />
          </span>
        </div>
        <div className="flex-1">
          <div className="text-[11px] font-bold tracking-wider text-muted">PAUSE</div>
          <div className="text-[26px] leading-none font-extrabold tabular-nums">{formatRest(remaining)}</div>
        </div>
        <button className={btn} onClick={() => add(-15)}>
          −15
        </button>
        <button className={btn} onClick={() => add(15)}>
          +15
        </button>
        <button className={`${btn} flex w-10 items-center justify-center px-0`} onClick={stop} aria-label="Pause überspringen">
          <SkipForward className="size-[18px]" />
        </button>
      </div>
    </div>
  )
}

/** Aktuelle Uhrzeit HH:MM:SS */
function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('de-DE', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatElapsed(ms: number, full = false): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  if (full) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${sec}`
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

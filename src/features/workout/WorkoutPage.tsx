import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Check, ChevronDown, Dumbbell, Flame, History, Layers, Minus, MoreVertical, NotebookPen, Plus, Repeat, SkipForward, Timer, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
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
  discardWorkout,
  dismissSuggestion,
  exerciseHistory,
  finishWorkout,
  getExerciseSets,
  getRunningWorkout,
  lastExerciseNote,
  removeSet,
  removeWorkoutExercise,
  setExerciseNote,
} from '@/db/workouts'
import { StarRating, RATING_LABELS } from '@/components/ui/StarRating'
import type { PerformedSet } from '@/domain/progression'
import { displayStep, displayToKg, formatLoad, formatNumber, formatSigned, formatRepRange, formatRest, kgToDisplay } from '@/lib/format'
import { formatDelta, formatLastSets } from './formatStats'
import { NumberInput } from '@/components/ui/NumberInput'
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '@/lib/labels'
import { useNow, useRestTimer, useWakeLock } from './restTimer'
import { RecentSessions } from './RecentSessions'
import { SuggestionInfo } from './SuggestionInfo'
import { bodyweightAt, effectiveLoad, loadKind, minWeight, scoreMetric, setAmount, setScore, type LoadKind } from '@/domain/load'
import { e1rm } from '@/domain/progression'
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

/** Gesamtvergleich einer Übung wie „Leistung“ der Einheit: bester Satz (geschätztes 1RM bzw. Wdh./Sekunden) ggü. letztem Training */
function exerciseTrend(row: Row, bodyweight: number | undefined): { now: number; before: number; pct: number } | null {
  const done = row.sets.filter((s) => s.setType === 'working' && s.completedAt)
  if (done.length === 0 || row.last.length === 0) return null
  const metric = scoreMetric(row.kind, bodyweight != null)
  const now = Math.max(...done.map((s) => setScore(metric, row.kind, s.actualWeight, s.actualReps ?? 0, bodyweight)))
  const before = Math.max(...row.last.map((p) => setScore(metric, row.kind, p.weight, p.reps, bodyweight)))
  return before > 0 ? { now, before, pct: (now - before) / before } : null
}

export function WorkoutPage() {
  const navigate = useNavigate()
  const settings = useSettings()
  const now = useNow(1000)
  const location = useLocation()
  // Nach dem Hinzufügen/Tauschen springt die Seite direkt zur betroffenen Übung
  const [currentId, setCurrentId] = useState<string | null>(() => (location.state as { focus?: string } | null)?.focus ?? null)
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
        const sessions = await exerciseHistory(we.exerciseId, db, { before: workout.startedAt })
        const all = sessions.flatMap((x) => x.sets)
        const loads = all.map((p) => effectiveLoad(kind, p.weight, bodyweight))
        return {
          we,
          exercise: exs[i],
          sets: await getExerciseSets(we.id),
          last: sessions[0]?.sets ?? [],
          kind,
          lastNote: await lastExerciseNote(we.exerciseId, workout.startedAt),
          prior: all.length ? { e1rm: Math.max(...all.map((p, k) => e1rm(loads[k]!, p.reps))), load: Math.max(...loads) } : null,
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
  const isDone = (r: Row) => r.sets.length > 0 && r.sets.every((s) => s.completedAt)
  const firstOpen = rows.find((r) => !isDone(r))
  const current = rows.find((r) => r.we.id === currentId) ?? firstOpen ?? rows[rows.length - 1]
  const volume = rows.reduce(
    (a, r) =>
      a +
      (r.kind === 'time'
        ? 0
        : r.sets
            .filter((s) => s.completedAt && s.setType !== 'warmup')
            .reduce((b, s) => b + effectiveLoad(r.kind, s.actualWeight, bodyweight) * (s.actualReps ?? 0), 0)),
    0,
  )
  const openSets = rows.reduce((a, r) => a + r.sets.filter((s) => !s.completedAt).length, 0)
  const doneCount = rows.filter(isDone).length

  const onExerciseFinished = (id: string) => {
    const idx = rows.findIndex((r) => r.we.id === id)
    const next = [...rows.slice(idx + 1), ...rows.slice(0, idx)].find((r) => !isDone(r) && r.we.id !== id)
    if (next) setCurrentId(next.we.id)
    return !!next
  }

  const finish = async () => {
    const res = await finishWorkout(workout.id, db, { rating, notes: workoutNote })
    stopRest()
    if (!res) {
      toast('Kein Satz erledigt – Training verworfen')
      navigate('/', { replace: true })
      return
    }
    navigate(`/history/${res.workoutId}`, { replace: true, state: { justFinished: true, newRecords: res.newRecords } })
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
            <p className="text-xs text-muted">
              {formatNumber(Math.round(kgToDisplay(volume, unit)))} {unit} bewegt
            </p>
          </div>
          <button onClick={() => setFinishOpen(true)} className="h-10 rounded-xl border border-accent px-4 text-sm font-bold text-accent">
            Beenden
          </button>
        </div>
        <div className="mt-2.5 flex items-center gap-2.5">
          <div className="flex h-1.5 flex-1 gap-[3px]">
            {rows.map((r) => {
              const done = r.sets.filter((s) => s.completedAt).length
              const cls = isDone(r) ? 'bg-accent' : done > 0 ? 'bg-accent/45' : 'bg-surface-2'
              return <span key={r.we.id} className={`flex-1 rounded-full ${cls} ${r === current ? 'ring-1 ring-text/40' : ''}`} />
            })}
          </div>
          <span className="text-xs font-semibold text-muted">
            {doneCount} / {rows.length}
          </span>
        </div>
      </header>

      <div className="flex-1 space-y-3 px-4 pb-32">
        <section aria-label="Zeit" className="grid grid-cols-2 divide-x divide-border rounded-2xl bg-surface py-3 text-center">
          <div>
            <div className="text-[10px] font-bold tracking-wider text-muted">UHRZEIT</div>
            <div className="mt-0.5 text-lg font-bold">{formatClock(now)} Uhr</div>
          </div>
          <div>
            <div className="text-[10px] font-bold tracking-wider text-muted">TRAININGSZEIT</div>
            <div className="mt-0.5 text-lg font-bold">{formatElapsed(now - workout.startedAt, true)}</div>
          </div>
        </section>

        <div className="flex justify-end">
          <button onClick={() => navigate('/workout/add')} className="flex h-11 items-center gap-2 rounded-xl bg-surface px-4 text-sm font-semibold text-accent active:bg-surface-2">
            <Plus className="size-4" /> Übung hinzufügen
          </button>
        </div>

        {current && (
          <ExerciseCard
            key={current.we.id}
            row={current}
            bodyweight={bodyweight}
            settings={settings}
            onExerciseFinished={() => onExerciseFinished(current.we.id)}
            onSkip={() => {
              // Letzte offene Übung übersprungen → direkt fragen, ob das Training beendet werden soll
              if (!onExerciseFinished(current.we.id)) setFinishOpen(true)
            }}
          />
        )}

        {rows.length > 1 && (
          <section className="space-y-1.5">
            <h3 className="mx-1 mb-1 text-xs font-semibold text-muted">Übungen</h3>
            {rows.map((r, i) => {
              if (r === current) return null
              const t = exerciseTrend(r, bodyweight)
              const hasPr = prSetIds(r, bodyweight).size > 0
              const doneSets = r.sets.filter((x) => x.setType === 'working' && x.completedAt)
              const name = r.exercise?.name ?? '?'
              const badge = (
                <span
                  className={`flex size-[22px] shrink-0 items-center justify-center rounded-md text-[11px] font-extrabold ${isDone(r) ? 'bg-accent/20 text-accent' : 'bg-surface-2 text-muted'}`}
                >
                  {isDone(r) ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </span>
              )
              // Noch nichts erledigt: nur der Name
              if (doneSets.length === 0) {
                return (
                  <button key={r.we.id} onClick={() => setCurrentId(r.we.id)} className="flex w-full items-center gap-2.5 rounded-xl bg-surface px-3 py-2.5 text-left active:bg-surface-2">
                    {badge}
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
                  </button>
                )
              }
              const vol = r.kind === 'time' ? 0 : doneSets.reduce((a, x) => a + setAmount(r.kind, x.actualWeight, x.actualReps ?? 0, bodyweight), 0)
              const better = t ? t.now > t.before : undefined
              const changed = !!t && Math.abs(t.now - t.before) >= 0.005
              const tone = !changed ? 'text-muted' : better ? 'text-success' : 'text-danger'
              return (
                <button key={r.we.id} onClick={() => setCurrentId(r.we.id)} className="w-full space-y-2.5 rounded-xl bg-surface px-3 py-2.5 text-left active:bg-surface-2">
                  <span className="flex items-center gap-2.5">
                    {badge}
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{name}</span>
                    {hasPr && <PrBadge />}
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
                    <span className="flex items-center justify-end gap-1.5 font-bold text-muted">
                      <Layers className="size-4" />
                      {doneSets.length}/{r.sets.filter((x) => x.setType === 'working').length} Sätze
                    </span>
                  </span>
                </button>
              )
            })}
          </section>
        )}
      </div>

      <RestBar />

      <Sheet open={finishOpen} onClose={() => setFinishOpen(false)} title="Training beenden?">
        <p className="mb-5 text-muted">
          {openSets > 0
            ? `Noch ${openSets} ${openSets === 1 ? 'offener Satz' : 'offene Sätze'} – ${openSets === 1 ? 'er wird' : 'sie werden'} nicht gespeichert.`
            : 'Alle Sätze erledigt. Stark! 💪'}
        </p>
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

function ExerciseCard({
  row,
  bodyweight,
  settings,
  onExerciseFinished,
  onSkip,
}: {
  row: Row
  bodyweight: number | undefined
  settings: Settings | undefined
  onExerciseFinished: () => void
  onSkip: () => void
}) {
  const { we, exercise, sets, last, kind } = row
  const unit = settings?.unit ?? 'kg'
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [noteOpen, setNoteOpen] = useState(false)
  const [noteDraft, setNoteDraft] = useState('')
  const startRest = useRestTimer((s) => s.start)
  const navigate = useNavigate()
  const untouched = sets.every((s) => !s.completedAt)
  const active = sets.find((s) => s.id === selectedId) ?? sets.find((s) => !s.completedAt)
  const w = (kg: number | undefined) => formatLoad(kind, kg, unit, true)
  let workingNo = 0

  const trend = exerciseTrend(row, bodyweight)
  const prIds = prSetIds(row, bodyweight)
  const lastText = last.length ? formatLastSets(last, unit, kind) : null
  const showBanner = we.suggestionType === 'weight_up' || we.suggestionType === 'weight_down'
  const up = we.suggestionType === 'weight_up'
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

  const onComplete = async (set: WorkoutSet, weight: number | undefined, reps: number, rir: number | undefined) => {
    const wasDone = !!set.completedAt
    await completeSet(set.id, { weight, reps, rir })
    setSelectedId(null)
    // Nur korrigiert: keine neue Pause, nicht zur nächsten Übung springen
    if (wasDone) return
    const remaining = sets.filter((s) => !s.completedAt && s.id !== set.id)
    startRest(set.setType === 'warmup' ? 60 : (we.restSeconds ?? 120))
    if (remaining.length === 0) onExerciseFinished()
  }

  return (
    <section className="space-y-2.5 rounded-[20px] bg-surface p-3.5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 text-[19px] leading-tight font-extrabold tracking-tight">
            {exercise?.name ?? 'Übung'}
            {trend && Math.abs(trend.now - trend.before) >= 0.005 && (
              <span className={`flex shrink-0 items-center gap-0.5 text-xs font-bold ${trend.now > trend.before ? 'text-success' : 'text-danger'}`}>
                <Trend now={trend.now} before={trend.before} className="size-4" />
                {formatDelta(trend.pct)}
              </span>
            )}
          </h2>
          <p className="mt-0.5 text-xs text-muted">
            {exercise ? `${MUSCLE_LABELS[exercise.primaryMuscle]} · ${EQUIPMENT_LABELS[exercise.equipment]} · ` : ''}
            {formatRepRange(kind, we.repMin ?? 0, we.repMax ?? 0)}
            {kind === 'time' ? '' : ' Wdh.'} · Pause {formatRest(we.restSeconds ?? 120)}
          </p>
          {we.notes && <p className="mt-1 text-xs text-text/80">📝 {we.notes}</p>}
          {we.note ? (
            <button onClick={() => { setNoteDraft(we.note ?? ''); setNoteOpen(true) }} className="mt-1 block w-full text-left text-xs text-warn">
              ✏️ {we.note}
            </button>
          ) : (
            row.lastNote && (
              <button
                onClick={() => { setNoteDraft(''); setNoteOpen(true) }}
                className="mt-1 block w-full text-left text-xs text-muted"
              >
                Letzte Notiz ({new Date(row.lastNote.at).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}): {row.lastNote.note}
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
        <button onClick={() => setMenuOpen(true)} className="flex size-9 items-center justify-center rounded-lg bg-surface-2 text-muted" aria-label="Übungsmenü">
          <MoreVertical className="size-[18px]" />
        </button>
      </div>

      {historyOpen && (
        <div className="rounded-xl bg-surface-2 px-3 py-1.5">
          <div className="pt-1 text-[10px] font-bold tracking-wider text-muted">LETZTE TRAININGS</div>
          <RecentSessions exerciseId={we.exerciseId} unit={unit} />
        </div>
      )}

      {showBanner ? (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 ${up ? 'border-suggest/35 bg-suggest/12' : 'border-warn/35 bg-warn/12'}`}
        >
          {up ? <ArrowUp className="size-5 shrink-0 text-suggest" strokeWidth={2.5} /> : <ArrowDown className="size-5 shrink-0 text-warn" strokeWidth={2.5} />}
          <div className="min-w-0 flex-1">
            <div className={`text-sm font-bold ${up ? 'text-blue-300' : 'text-orange-300'}`}>
              {we.suggestionAccepted === false
                ? `Bei ${formatLoad(kind, we.previousWeight, unit)} bleiben`
                : `${changeText}: ${formatLoad(kind, we.suggestionWeight, unit)}`}
            </div>
            <div className="truncate text-[11px] text-muted">
              {lastText ? `Letztes Mal ${lastText}` : ''}
              {!up && ' · Technik/Erholung prüfen'}
            </div>
          </div>
          {we.suggestionType && <SuggestionInfo name={exercise?.name ?? 'Übung'} type={we.suggestionType} reason={we.suggestionReason} kind={kind} unit={unit} next={we.suggestionWeight} />}
          {we.suggestionAccepted === false ? (
            <button onClick={() => void acceptSuggestion(we.id)} className={`rounded-lg px-2.5 py-1.5 text-xs font-bold text-bg ${up ? 'bg-suggest' : 'bg-warn'}`}>
              Übernehmen
            </button>
          ) : (
            <button onClick={() => void dismissSuggestion(we.id)} className="flex size-8 items-center justify-center rounded-lg text-muted" aria-label="Vorschlag verwerfen">
              <X className="size-4" />
            </button>
          )}
        </div>
      ) : (
        <p className="flex items-center gap-1.5 px-0.5 text-xs text-muted">
          {we.suggestionType === 'reps_up' && <ArrowUp className="size-3.5 text-suggest" strokeWidth={2.5} />}
          {lastText ? (
            <>
              {we.suggestionType === 'reps_up' && <span className="font-semibold text-suggest">{kind === 'time' ? 'Zeit steigern' : 'Wdh. steigern'}</span>}
              {we.suggestionType === 'reps_up' && ' · '}
              Letztes Mal {lastText}
            </>
          ) : (
            we.estimatedStart
              ? 'Erstes Mal – Startgewicht aus ähnlichen Übungen geschätzt. Taste dich heran.'
              : kind === 'weight'
                ? 'Erstes Mal – taste dich ans Arbeitsgewicht heran.'
                : 'Erstes Mal – schau, was geht.'
          )}
          {we.suggestionType && (
            <span className="ml-auto">
              <SuggestionInfo name={exercise?.name ?? 'Übung'} type={we.suggestionType} reason={we.suggestionReason} kind={kind} unit={unit} />
            </span>
          )}
        </p>
      )}

      <div className="grid grid-cols-[22px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.25fr)_38px] items-center gap-1.5 px-1 text-[10px] font-bold tracking-wider text-muted">
        <span>#</span>
        <span>LETZT</span>
        <span className="text-suggest">ZIEL</span>
        <span>{kind === 'time' ? 'ERGEBNIS' : `ERGEBNIS · ${kind === 'bodyweight' ? 'KG ±' : unit.toUpperCase()} × WDH`}</span>
        <span />
      </div>

      <div className="space-y-1">
        {sets.map((s) => {
          const label = s.setType === 'warmup' ? 'W' : String(++workingNo)
          const warm = s.setType === 'warmup'
          // Letztes Training: der gleiche Arbeitssatz (1., 2., …)
          const prev = warm ? undefined : last[workingNo - 1]
          const prevText = prev ? (kind === 'time' ? `${prev.reps} s` : `${w(prev.weight)} × ${prev.reps}`) : '–'
          const target = kind === 'time' ? `${s.targetReps ?? '–'} s` : `${w(s.targetWeight)} × ${s.targetReps ?? '–'}`
          const done = !!s.completedAt
          const isActive = s === active
          // Nur was sich ggü. dem gleichen Satz vom letzten Mal geändert hat, wird eingefärbt;
          // Wdh. zählen nur bei gleichem Gewicht (mehr Gewicht mit weniger Wdh. ist keine Verschlechterung)
          const cmp = (a: number, b: number) => (a > b + 0.001 ? 'text-success' : a < b - 0.001 ? 'text-danger' : '')
          const sameWeight = !!prev && (kind === 'time' || Math.abs((s.actualWeight ?? 0) - prev.weight) < 0.001)
          const weightCls = done && prev && kind !== 'time' ? cmp(s.actualWeight ?? 0, prev.weight) : ''
          const hit = s.targetReps == null ? undefined : (s.actualReps ?? 0) >= s.targetReps
          const repsCls = !done || warm ? '' : prev ? (sameWeight ? cmp(s.actualReps ?? 0, prev.reps) : '') : hit === undefined ? '' : hit ? 'text-success' : 'text-warn'
          return (
            <div key={s.id} className={isActive ? 'rounded-2xl bg-surface-2 p-1 shadow-[inset_0_0_0_1.5px_var(--color-accent)]' : ''}>
              <button
                onClick={() => setSelectedId(isActive ? null : s.id)}
                className="grid w-full grid-cols-[22px_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.25fr)_38px] items-center gap-1.5 rounded-xl px-1 py-1.5 text-left"
                aria-label={`Satz ${label}${done ? ' bearbeiten' : ''}`}
              >
                <span className={`text-[13px] font-bold ${warm ? 'text-muted' : ''}`}>{label}</span>
                <span className="truncate text-[13px] text-text/80">{warm ? '' : prevText}</span>
                <span className="truncate text-[13px] font-semibold text-suggest">{target}</span>
                <span className="flex min-w-0 items-center gap-1.5 text-[15px] font-bold">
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
                  ) : (
                    <span className="text-muted">–</span>
                  )}
                </span>
                <span
                  className={`flex size-8 items-center justify-center rounded-[10px] ${done ? (warm ? 'bg-surface-2 text-muted' : 'bg-accent text-bg') : 'border border-border text-transparent'}`}
                >
                  <Check className="size-4" strokeWidth={3} />
                </span>
              </button>
              {isActive && (
                <ActiveSetRow
                  key={`${s.id}:${s.targetWeight}:${s.targetReps}`}
                  set={s}
                  step={displayStep(we.weightStep || 2.5, unit)}
                  unit={unit}
                  kind={kind}
                  showRir={settings?.showRir ?? true}
                  onComplete={(weight, reps, rir) => void onComplete(s, weight, reps, rir)}
                />
              )}
            </div>
          )
        })}
      </div>

      {!active && (
        <button onClick={() => void addSet(we.id)} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-sm font-semibold text-muted">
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

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={exercise?.name ?? 'Übung'}>
        <SheetAction icon={NotebookPen} label={we.note ? 'Notiz bearbeiten' : 'Notiz hinzufügen'} onClick={() => { setMenuOpen(false); setNoteDraft(we.note ?? ''); setNoteOpen(true) }} />
        <SheetAction icon={Plus} label="Satz hinzufügen" onClick={() => { setMenuOpen(false); void addSet(we.id) }} />
        <SheetAction icon={Flame} label="Aufwärmsatz hinzufügen" onClick={() => { setMenuOpen(false); void addWarmupSet(we.id) }} />
        {sets.some((s) => !s.completedAt) && (
          <SheetAction
            icon={Trash2}
            label="Letzten offenen Satz entfernen"
            onClick={() => {
              setMenuOpen(false)
              const open = sets.filter((s) => !s.completedAt)
              void removeSet(open[open.length - 1]!.id)
            }}
          />
        )}
        {untouched && (
          <SheetAction icon={Repeat} label="Übung tauschen" onClick={() => { setMenuOpen(false); navigate(`/workout/add?swap=${we.id}`) }} />
        )}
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
        <SheetAction icon={SkipForward} label="Übung überspringen" onClick={() => { setMenuOpen(false); onSkip() }} />
        {exercise?.cue && <p className="mt-3 px-2 text-sm text-muted">💡 {exercise.cue}</p>}
      </Sheet>
    </section>
  )
}

function ActiveSetRow({
  set,
  step,
  unit,
  kind,
  showRir,
  onComplete,
}: {
  set: WorkoutSet
  step: number
  unit: Settings['unit']
  kind: LoadKind
  showRir: boolean
  onComplete: (weight: number | undefined, reps: number, rir: number | undefined) => void
}) {
  const [weight, setWeight] = useState(set.actualWeight ?? set.targetWeight ?? 0)
  const [reps, setReps] = useState(set.actualReps ?? set.targetReps ?? 8)
  const [rir, setRir] = useState<number | undefined>(set.rir)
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

  const btn = 'flex size-11 shrink-0 items-center justify-center rounded-xl bg-border text-xl font-semibold active:bg-muted/40'
  return (
    <div ref={ref} className="space-y-2.5 px-1 pt-1 pb-1.5">
      <div className="flex items-center gap-2">
        {kind !== 'time' && (
        <div className="flex flex-1 items-center justify-between rounded-xl bg-surface px-1 py-1" role="group" aria-label="Gewicht">
          <button className={btn} onClick={() => setWeight(displayToKg(round(display - step), unit))} aria-label="Gewicht verringern">−</button>
          <span className="flex flex-col items-center leading-none">
            <NumberInput label="Gewicht" decimal min={minDisplay} max={1000} value={display} onChange={(v) => setWeight(displayToKg(v, unit))} className="h-7 w-16 text-xl font-extrabold" />
            {kind === 'bodyweight' ? (
              <button
                type="button"
                onClick={() => setWeight(-weight)}
                disabled={display === 0}
                className="mt-0.5 text-[10px] font-bold whitespace-nowrap text-muted"
                aria-label="Zusatz bzw. Unterstützung umschalten"
              >
                {bwLabel}
              </button>
            ) : (
              <span className="mt-0.5 text-[10px] font-bold text-muted">{unit.toUpperCase()}</span>
            )}
          </span>
          <button className={btn} onClick={() => setWeight(displayToKg(round(display + step), unit))} aria-label="Gewicht erhöhen">+</button>
        </div>
        )}
        <div className="flex flex-1 items-center justify-between rounded-xl bg-surface px-1 py-1" role="group" aria-label="Wiederholungen">
          <button className={btn} onClick={() => setReps(Math.max(0, reps - repStep))} aria-label={kind === 'time' ? 'Sekunden verringern' : 'Wiederholungen verringern'}>−</button>
          <span className="flex flex-col items-center leading-none">
            <NumberInput label={kind === 'time' ? 'Sekunden' : 'Wiederholungen'} max={kind === 'time' ? 3600 : 100} value={reps} onChange={setReps} className="h-7 w-12 text-xl font-extrabold" />
            <span className="mt-0.5 text-[10px] font-bold text-muted">{kind === 'time' ? 'SEK' : 'WDH'}</span>
          </span>
          <button className={btn} onClick={() => setReps(reps + repStep)} aria-label={kind === 'time' ? 'Sekunden erhöhen' : 'Wiederholungen erhöhen'}>+</button>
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
      <button
        onClick={() => onComplete(kind === 'time' ? undefined : weight, reps, rir)}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent text-[15px] font-extrabold text-bg active:brightness-90"
      >
        <Check className="size-5" strokeWidth={3} /> {set.completedAt ? 'Änderung speichern' : 'Satz erledigt'}
      </button>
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
        <div className="flex size-12 shrink-0 items-center justify-center rounded-full" style={{ background: `conic-gradient(var(--color-accent) 0 ${pct}%, var(--color-border) ${pct}% 100%)` }}>
          <span className="flex size-[38px] items-center justify-center rounded-full bg-surface-2">
            <Timer className="size-[18px] text-accent" />
          </span>
        </div>
        <div className="flex-1">
          <div className="text-[11px] font-bold tracking-wider text-muted">PAUSE</div>
          <div className="text-[26px] leading-none font-extrabold tabular-nums">{formatRest(remaining)}</div>
        </div>
        <button className={btn} onClick={() => add(-15)}>−15</button>
        <button className={btn} onClick={() => add(15)}>+15</button>
        <button className={`${btn} flex w-10 items-center justify-center px-0`} onClick={stop} aria-label="Pause überspringen">
          <SkipForward className="size-[18px]" />
        </button>
      </div>
    </div>
  )
}

/** Aktuelle Uhrzeit HH:MM:SS */
function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function formatElapsed(ms: number, full = false): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  if (full) return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${sec}`
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

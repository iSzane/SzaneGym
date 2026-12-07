import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Check, ChevronDown, Flame, History, MoreVertical, Plus, Repeat, SkipForward, Timer, Trash2, X } from 'lucide-react'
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
  removeSet,
  removeWorkoutExercise,
} from '@/db/workouts'
import type { PerformedSet } from '@/domain/progression'
import { displayStep, displayToKg, formatLoad, formatNumber, formatRepRange, formatRest, kgToDisplay } from '@/lib/format'
import { formatLastSets } from './formatStats'
import { NumberInput } from '@/components/ui/NumberInput'
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '@/lib/labels'
import { useNow, useRestTimer, useWakeLock } from './restTimer'
import { RecentSessions } from './RecentSessions'
import { SuggestionInfo } from './SuggestionInfo'
import { bodyweightAt, effectiveLoad, loadKind, minWeight, type LoadKind } from '@/domain/load'

interface Row {
  we: WorkoutExercise
  exercise: Exercise | undefined
  sets: WorkoutSet[]
  last: PerformedSet[]
  kind: LoadKind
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
  const stopRest = useRestTimer((s) => s.stop)

  const data = useLiveQuery(async () => {
    const workout = await getRunningWorkout()
    if (!workout) return null
    const wes = await db.workoutExercises.where('workoutId').equals(workout.id).sortBy('orderIndex')
    const exs = await db.exercises.bulkGet(wes.map((we) => we.exerciseId))
    const rows: Row[] = await Promise.all(
      wes.map(async (we, i) => ({
        we,
        exercise: exs[i],
        sets: await getExerciseSets(we.id),
        last: (await exerciseHistory(we.exerciseId, db, { before: workout.startedAt, limit: 1 }))[0]?.sets ?? [],
        kind: loadKind(exs[i]),
      })),
    )
    const bodyweight = bodyweightAt(await db.bodyEntries.toArray(), workout.startedAt)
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
    const res = await finishWorkout(workout.id)
    stopRest()
    if (!res) {
      toast('Kein Satz erledigt – Training verworfen')
      navigate('/', { replace: true })
      return
    }
    navigate(`/history/${res.workoutId}`, { replace: true, state: { justFinished: true, newRecords: res.newRecords } })
  }

  return (
    <div className="flex min-h-full flex-col tabular-nums">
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
              {formatElapsed(now - workout.startedAt)} · {formatNumber(Math.round(kgToDisplay(volume, unit)))} {unit} bewegt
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
        {current && (
          <ExerciseCard
            key={current.we.id}
            row={current}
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
              const done = r.sets.filter((s) => s.completedAt).length
              const working = r.sets.filter((s) => s.setType === 'working')
              const w = working[0]?.targetWeight
              return (
                <button
                  key={r.we.id}
                  onClick={() => setCurrentId(r.we.id)}
                  className="flex w-full items-center gap-2.5 rounded-xl bg-surface px-3 py-2.5 text-left active:bg-surface-2"
                >
                  <span
                    className={`flex size-[22px] shrink-0 items-center justify-center rounded-md text-[11px] font-extrabold ${isDone(r) ? 'bg-accent/20 text-accent' : 'bg-surface-2 text-muted'}`}
                  >
                    {isDone(r) ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                  </span>
                  <span className={`min-w-0 flex-1 truncate text-sm font-semibold ${isDone(r) ? 'text-muted' : ''}`}>{r.exercise?.name ?? '?'}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {done > 0
                      ? `${done}/${r.sets.length}`
                      : `${working.length} × ${formatRepRange(r.kind, r.we.repMin ?? 0, r.we.repMax ?? 0)}${r.kind === 'time' ? '' : r.kind === 'bodyweight' ? ` · ${formatLoad(r.kind, w, unit)}` : w != null ? ` · ${formatNumber(kgToDisplay(w, unit))} ${unit}` : ''}`}
                  </span>
                </button>
              )
            })}
          </section>
        )}
        <button
          onClick={() => navigate('/workout/add')}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-dashed border-border text-sm font-semibold text-accent"
        >
          <Plus className="size-4" /> Übung hinzufügen
        </button>
      </div>

      <RestBar />

      <Sheet open={finishOpen} onClose={() => setFinishOpen(false)} title="Training beenden?">
        <p className="mb-5 text-muted">
          {openSets > 0
            ? `Noch ${openSets} ${openSets === 1 ? 'offener Satz' : 'offene Sätze'} – ${openSets === 1 ? 'er wird' : 'sie werden'} nicht gespeichert.`
            : 'Alle Sätze erledigt. Stark! 💪'}
        </p>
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
  settings,
  onExerciseFinished,
  onSkip,
}: {
  row: Row
  settings: Settings | undefined
  onExerciseFinished: () => void
  onSkip: () => void
}) {
  const { we, exercise, sets, last, kind } = row
  const unit = settings?.unit ?? 'kg'
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const startRest = useRestTimer((s) => s.start)
  const navigate = useNavigate()
  const untouched = sets.every((s) => !s.completedAt)
  const active = sets.find((s) => s.id === selectedId) ?? sets.find((s) => !s.completedAt)
  const w = (kg: number | undefined) => formatLoad(kind, kg, unit, true)
  let workingNo = 0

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
          <h2 className="text-[19px] leading-tight font-extrabold tracking-tight">{exercise?.name ?? 'Übung'}</h2>
          <p className="mt-0.5 text-xs text-muted">
            {exercise ? `${MUSCLE_LABELS[exercise.primaryMuscle]} · ${EQUIPMENT_LABELS[exercise.equipment]} · ` : ''}
            {formatRepRange(kind, we.repMin ?? 0, we.repMax ?? 0)}
            {kind === 'time' ? '' : ' Wdh.'} · Pause {formatRest(we.restSeconds ?? 120)}
          </p>
          {we.notes && <p className="mt-1 text-xs text-text/80">📝 {we.notes}</p>}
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
            kind === 'weight' ? 'Erstes Mal – taste dich ans Arbeitsgewicht heran.' : 'Erstes Mal – schau, was geht.'
          )}
          {we.suggestionType && (
            <span className="ml-auto">
              <SuggestionInfo name={exercise?.name ?? 'Übung'} type={we.suggestionType} reason={we.suggestionReason} kind={kind} unit={unit} />
            </span>
          )}
        </p>
      )}

      <div className="grid grid-cols-[28px_62px_62px_minmax(0,1fr)_minmax(0,1fr)_40px] items-center gap-1.5 px-0.5 text-[10px] font-bold tracking-wider text-muted">
        <span>SATZ</span>
        <span className="text-suggest">ZIEL</span>
        <span>LETZT</span>
        <span className="text-center">{kind === 'time' ? '' : kind === 'bodyweight' ? 'KG ±' : unit.toUpperCase()}</span>
        <span className="text-center">{kind === 'time' ? 'SEK' : 'WDH'}</span>
        <span />
      </div>

      <div className="space-y-1">
        {sets.map((s) => {
          const label = s.setType === 'warmup' ? 'W' : String(++workingNo)
          // Letztes Training: der gleiche Arbeitssatz (1., 2., …) – so sieht man direkt den Vergleich
          const prev = s.setType === 'working' ? last[workingNo - 1] : undefined
          const prevText = prev ? (kind === 'time' ? `${prev.reps} s` : `${w(prev.weight)} × ${prev.reps}`) : '–'
          const target = kind === 'time' ? `${s.targetReps ?? '–'} s` : `${w(s.targetWeight)} × ${s.targetReps ?? '–'}`
          if (s === active) {
            return (
              <ActiveSetRow
                key={`${s.id}:${s.targetWeight}:${s.targetReps}`}
                set={s}
                label={label}
                target={target}
                prevText={s.setType === 'working' ? prevText : undefined}
                step={displayStep(we.weightStep || 2.5, unit)}
                unit={unit}
                kind={kind}
                showRir={settings?.showRir ?? true}
                onComplete={(weight, reps, rir) => void onComplete(s, weight, reps, rir)}
              />
            )
          }
          const done = !!s.completedAt
          const hit = done && (s.actualReps ?? 0) >= (s.targetReps ?? 0)
          return (
            <button
              key={s.id}
              onClick={() => setSelectedId(s.id)}
              className="grid w-full grid-cols-[28px_62px_62px_minmax(0,1fr)_minmax(0,1fr)_40px] items-center gap-1.5 rounded-xl px-0.5 py-1 text-left"
            >
              <span className={`text-[13px] font-bold ${s.setType === 'warmup' ? 'text-muted' : ''}`}>{label}</span>
              <span className="text-xs text-suggest">{target}</span>
              <span className="text-xs">{s.setType === 'working' ? prevText : '–'}</span>
              <span className={`text-center text-base font-bold ${done ? '' : 'text-muted'}`}>{w(done ? s.actualWeight : s.targetWeight)}</span>
              <span className={`text-center text-base font-bold ${!done ? 'text-muted' : s.setType === 'warmup' ? '' : hit ? 'text-success' : 'text-warn'}`}>
                {done ? s.actualReps : (s.targetReps ?? '–')}
                {done && s.rir != null && <span className="ml-1 text-[10px] font-semibold text-muted">@{s.rir}</span>}
              </span>
              <span
                className={`flex size-9 items-center justify-center rounded-[10px] ${done ? (s.setType === 'warmup' ? 'bg-surface-2 text-muted' : 'bg-accent text-bg') : 'border border-border text-transparent'}`}
              >
                <Check className="size-[18px]" strokeWidth={3} />
              </span>
            </button>
          )
        })}
      </div>

      {!active && (
        <button onClick={() => void addSet(we.id)} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-sm font-semibold text-muted">
          <Plus className="size-4" /> Satz hinzufügen
        </button>
      )}

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={exercise?.name ?? 'Übung'}>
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
  label,
  target,
  prevText,
  step,
  unit,
  kind,
  showRir,
  onComplete,
}: {
  set: WorkoutSet
  label: string
  target: string
  prevText?: string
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
    <div ref={ref} className="space-y-2.5 rounded-2xl bg-surface-2 p-2.5 shadow-[inset_0_0_0_1.5px_var(--color-accent)]">
      <div className="flex items-baseline gap-2 px-1">
        <span className="text-[13px] font-extrabold">{label === 'W' ? 'Aufwärmsatz' : `Satz ${label}`}</span>
        <span className="text-xs text-suggest">Ziel {target}</span>
        {prevText && prevText !== '–' && <span className="text-xs">Letztes Mal {prevText}</span>}
      </div>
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

function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

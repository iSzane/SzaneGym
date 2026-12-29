import { useLiveQuery } from 'dexie-react-hooks'
import { Armchair, CircleCheck, History, MoreVertical, Plus, Target } from 'lucide-react'
import { useRef, useState } from 'react'
import type { DragProps } from '@/components/ui/LongPressSortable'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import type { Settings, WorkoutSet } from '@/db/types'
import { addSet, completeSet, getExerciseSets, openSetValues, reopenSet, setExerciseNote, setExerciseSkipped } from '@/db/workouts'
import { displayStep, formatLoad, formatRepRange } from '@/lib/format'
import { ActiveSetRow, type SetValues } from './ActiveSetRow'
import { ExerciseMenu } from './ExerciseMenu'
import { formatDelta } from './formatStats'
import { MachineInfoSheet } from './MachineInfoSheet'
import { SeatHeightField } from './SeatHeightField'
import { exerciseParts } from '@/lib/exerciseName'
import { getSeatHeight, setSeatHeight } from '@/db/seatHeight'
import { LastOnDay, RecentSessions } from './RecentSessions'
import { useRestTimer } from './restTimer'
import { SET_GRID, SetRow } from './SetRow'
import { SuggestionBar } from './SuggestionBar'
import { Trend } from './Trend'
import { exerciseTrend, prSetIds, type Row } from './workoutRow'

/** Aufgeklappte Übung im laufenden Training */
export function ExerciseCard({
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
  const openNote = (draft: string) => {
    setNoteDraft(draft)
    setNoteOpen(true)
  }
  // Angefangen und Rest übersprungen: offene Sätze sind „übersprungen“ (orange abgehakt), kein aktiver Satz
  const skippedRest = !!we.skipped && sets.some((s) => s.completedAt)
  const active = sets.find((s) => s.id === selectedId) ?? (skippedRest ? undefined : sets.find((s) => !s.completedAt))
  const workingTarget = sets.find((s) => s.setType === 'working')?.targetWeight
  const w = (kg: number | undefined) => formatLoad(kind, kg, unit)
  let workingNo = 0

  const { title, sub } = exerciseParts(exercise)
  const trend = exerciseTrend(row, bodyweight)
  const seat = useLiveQuery(async () => (we.machineId ? (await db.machines.get(we.machineId))?.seatHeight?.trim() : getSeatHeight(we.exerciseId)), [we.machineId, we.exerciseId])
  // Mehr Arbeitssätze beim letzten Mal als heute: die Tabelle zeigt sie nicht, also extra nennen
  const extraLast = last.slice(sets.filter((s) => s.setType === 'working').length)
  const prIds = prSetIds(row, bodyweight)

  // Aktuelle Eingabe des geöffneten Satzes – das Häkchen in der Zeile übernimmt sie
  const valuesRef = useRef<SetValues>({ weight: undefined, reps: 0, rir: undefined })
  const toggleSet = (s: WorkoutSet) => {
    if (s.completedAt) {
      // Häkchen entfernen: Satz wird wieder bearbeitbar
      void reopenSet(s.id)
      setSelectedId(s.id)
    } else if (s === active) {
      const v = valuesRef.current
      void onComplete(s, v.weight, v.reps, v.rir)
    } else {
      // Direkt abgehakt, ohne den Satz zu öffnen: eigene Eingabe bzw. bisheriges Ergebnis, sonst das Ziel
      const v = openSetValues(s)
      void onComplete(s, kind === 'time' ? undefined : v.weight, v.reps ?? 0, v.rir)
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
            <h2 className="min-w-0 flex-1 text-[19px] leading-tight font-extrabold tracking-tight">{title}</h2>
            {trend && Math.abs(trend.now - trend.before) >= 0.005 && (
              <span className={`flex h-10 shrink-0 items-center gap-0.5 text-[13px] font-bold ${trend.now > trend.before ? 'text-success' : 'text-danger'}`}>
                <Trend now={trend.now} before={trend.before} className="size-4" />
                {formatDelta(trend.pct)}
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3.5 text-[13px] text-text/80">
            {sub && <span className="text-muted">{sub}</span>}
            <span className="shrink-0" aria-label={kind === 'time' ? undefined : `${formatRepRange(kind, we.repMin ?? 0, we.repMax ?? 0)} Wiederholungen`}>
              {formatRepRange(kind, we.repMin ?? 0, we.repMax ?? 0)}
              {kind === 'time' ? '' : 'x'}
            </span>
            {seat && (
              <button onClick={() => setMachineOpen(true)} className="-m-2 flex min-w-0 items-center gap-1 p-2" aria-label={`Sitzhöhe ${seat} – ${we.machineId ? 'Gerät öffnen' : 'ändern'}`}>
                <Armchair className="size-4 shrink-0 text-muted" />
                <span className="truncate">{seat}</span>
              </button>
            )}
          </div>
          {we.notes && <p className="mt-1 text-xs text-text/80">📝 {we.notes}</p>}
          {we.note ? (
            <button
              onClick={() => openNote(we.note ?? '')}
              className="mt-1 block w-full text-left text-xs text-warn"
            >
              ✏️ {we.note}
            </button>
          ) : (
            row.lastNote && (
              <button
                onClick={() => openNote('')}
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
          className={`tap-44 flex size-10 items-center justify-center rounded-lg ${historyOpen ? 'bg-text text-bg' : 'bg-surface-2 text-muted'}`}
          aria-label="Letzte Trainings dieser Übung"
        >
          <History className="size-[18px]" />
        </button>
        <button
          onClick={() => setMenuOpen(true)}
          className="tap-44 flex size-10 items-center justify-center rounded-lg bg-surface-2 text-muted"
          aria-label="Übungsmenü"
        >
          <MoreVertical className="size-[18px]" />
        </button>
      </div>

      {historyOpen && (
        <div className="rounded-xl bg-surface-2 px-3 py-1.5">
          <LastOnDay exerciseId={we.exerciseId} workoutId={we.workoutId} unit={unit} />
          <div className="pt-1 text-[10px] font-bold tracking-wider text-muted">LETZTE TRAININGS (ALLE TAGE)</div>
          <RecentSessions exerciseId={we.exerciseId} unit={unit} />
        </div>
      )}

      <SuggestionBar we={we} name={exercise?.name ?? 'Übung'} kind={kind} unit={unit} trainedBefore={last.length > 0 && (we.suggestionType != null || !we.estimatedStart)} />

      <div className={`${SET_GRID} pr-11 pl-1 text-[10px] font-bold tracking-wider text-muted`}>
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
      </div>

      <div className="space-y-1">
        {sets.map((s) => {
          const warm = s.setType === 'warmup'
          if (!warm) workingNo++
          const isActive = s === active
          const skipped = !s.completedAt && skippedRest
          return (
            <div key={s.id} className={isActive ? 'rounded-2xl bg-surface-2 p-1 shadow-[inset_0_0_0_1.5px_var(--color-accent)]' : ''}>
              <SetRow
                set={s}
                label={warm ? 'W' : String(workingNo)}
                kind={kind}
                unit={unit}
                prev={warm ? undefined : last[workingNo - 1]}
                workingTarget={workingTarget}
                isActive={isActive}
                skipped={skipped}
                isPr={prIds.has(s.id)}
                onSelect={() => setSelectedId(isActive ? null : s.id)}
                onToggle={() => {
                  if (!skipped) return toggleSet(s)
                  // Übersprungenen Satz doch machen: Übung gilt nicht mehr als übersprungen
                  void setExerciseSkipped(we.id, false)
                  setSelectedId(s.id)
                }}
              />
              {isActive && !s.completedAt && (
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
          className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-sm font-semibold text-muted"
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

      {!we.machineId && (
        <Sheet open={machineOpen} onClose={() => setMachineOpen(false)} title={title} subtitle={sub}>
          <SeatHeightField value={seat} onSave={(value) => void setSeatHeight(we.exerciseId, value)} />
          <p className="mt-2 text-xs text-muted">Gilt für diese Übung an allen Trainingstagen.</p>
        </Sheet>
      )}
      {we.machineId && <MachineInfoSheet open={machineOpen} onClose={() => setMachineOpen(false)} machineId={we.machineId} currentWeight={sets.find((x) => x.setType === 'working')?.targetWeight} unit={unit} />}

      <ExerciseMenu
        row={row}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onNote={() => openNote(we.note ?? '')}
        onMachine={() => setMachineOpen(true)}
        onSkip={onSkip}
        onRemoved={onExerciseFinished}
      />
    </section>
  )
}

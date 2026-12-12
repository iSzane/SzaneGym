import { useLiveQuery } from 'dexie-react-hooks'
import { isImportNote } from '@/lib/importNote'
import { ArrowDown, ArrowUp, ChevronDown, Clock, Flame, Share2, Dumbbell, Equal, Layers, Minus, NotebookPen, Pencil, Plus, Trash2, Trophy } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { ConfirmSheet, Sheet } from '@/components/ui/Sheet'
import { Stepper } from '@/components/ui/Stepper'
import { toast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import { useSettings } from '@/db/settings'
import { workoutSummaries } from '@/db/stats'
import type { Workout, WorkoutExercise, WorkoutSet } from '@/db/types'
import type { PerformedSet } from '@/domain/progression'
import { addFinishedSet, deleteFinishedSet, discardWorkout, exerciseHistory, getExerciseSets, nextSuggestions, setExerciseNote, setWorkoutFeedback, updateFinishedSet, type NextSuggestion } from '@/db/workouts'
import { loadExportWorkouts } from '@/db/exportData'
import { exportFileName, workoutsToPdfLines } from '@/domain/exportData'
import { buildPdf } from '@/domain/pdf'
import { shareBytes } from '@/platform/share'
import { RATING_LABELS, StarRating } from '@/components/ui/StarRating'
import { displayStep, displayToKg, formatAmount, formatLoad, formatNumber, kgToDisplay } from '@/lib/format'
import { bodyweightAt, loadKind, minWeight, setAmount, type LoadKind } from '@/domain/load'
import { formatDelta, formatDuration } from './formatStats'
import { SuggestionInfo } from './SuggestionInfo'
import { PrBadge, Trend } from './Trend'

interface Editing {
  /** Fehlt beim Nachtragen eines neuen Satzes */
  set?: WorkoutSet
  we: WorkoutExercise
  name: string
  kind: LoadKind
  /** Letzter Satz der Übung – Vorbelegung beim Nachtragen */
  last?: WorkoutSet
}

/** Zusammenfassung direkt nach dem Training und Detailansicht (inkl. Korrigieren) aus dem Verlauf. */
export function WorkoutDetailPage() {
  const { workoutId = '' } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  // back: wohin „Zurück“ führt (z. B. Startseite oder gefilterter Verlauf)
  const state = location.state as { justFinished?: boolean; back?: string } | null
  const settings = useSettings()
  const unit = settings?.unit ?? 'kg'
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [noteFor, setNoteFor] = useState<{ we: WorkoutExercise; name: string } | null>(null)
  const [noteDraft, setNoteDraft] = useState('')

  const data = useLiveQuery(async () => {
    const summary = (await workoutSummaries()).find((s) => s.workout.id === workoutId)
    if (!summary) return null
    const wes = await db.workoutExercises.where('workoutId').equals(workoutId).sortBy('orderIndex')
    const exs = await db.exercises.bulkGet(wes.map((we) => we.exerciseId))
    const body = await db.bodyEntries.toArray()
    const bw = bodyweightAt(body, summary.workout.startedAt)
    // Rekord-Abzeichen: die erste Zeile je Übung und Art ist nur die Basis (erstes Training), kein echter Rekord
    const allRecords = (await db.personalRecords.toArray()).sort((x, y) => x.achievedAt - y.achievedAt)
    const seenRecord = new Set<string>()
    const records = new Set<string>()
    for (const rec of allRecords) {
      const k = `${rec.exerciseId}:${rec.type}`
      if (seenRecord.has(k)) records.add(rec.workoutSetId)
      else seenRecord.add(k)
    }
    const rows = await Promise.all(
      wes.map(async (we, i) => ({ we, name: exs[i]?.name ?? '?', kind: loadKind(exs[i]), sets: (await getExerciseSets(we.id)).filter((s) => s.completedAt) })).map(async (p) => {
        const r = await p
        // Bewegtes Volumen der Übung (Arbeitssätze): Last × Wdh., wie in der Trainingssumme
        const work = r.sets.filter((x) => x.setType !== 'warmup')
        const volume = r.kind === 'time' ? 0 : work.reduce((a, x) => a + setAmount(r.kind, x.actualWeight, x.actualReps ?? 0, bw), 0)
        // Letztes Training dieser Übung zum Vergleich (Satz für Satz, dazu das Gesamtvolumen)
        const [last] = await exerciseHistory(r.we.exerciseId, db, { before: summary.workout.startedAt, limit: 1 })
        const lastBw = last ? bodyweightAt(body, last.workout.startedAt) : undefined
        const prev = last ? { date: last.workout.startedAt, sets: last.sets, amounts: last.sets.map((x) => setAmount(r.kind, x.weight, x.reps, lastBw)) } : null
        return { ...r, volume, amounts: work.map((x) => setAmount(r.kind, x.actualWeight, x.actualReps ?? 0, bw)), prev }
      }),
    )
    return { summary, rows, records, next: await nextSuggestions(workoutId) }
  }, [workoutId])

  if (data === undefined) return null
  if (data === null) {
    // Letzter Satz gelöscht → Training existiert nicht mehr
    return (
      <>
        <PageHeader title="Training" backTo="/history" />
        <p className="p-6 text-center text-muted">Dieses Training existiert nicht mehr.</p>
      </>
    )
  }

  const { summary, rows, records, next } = data
  const date = new Date(summary.workout.startedAt).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <>
      <PageHeader
        title={state?.justFinished ? 'Geschafft! 💪' : summary.workout.name}
        backTo={state?.justFinished ? '/' : (state?.back ?? '/history')}
        action={
          <div className="flex gap-2">
            <button
              onClick={async () => {
                try {
                  const [w] = await loadExportWorkouts({ workoutId })
                  if (!w) return
                  const res = await shareBytes(
                    exportFileName('pdf', summary.workout.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'training'),
                    buildPdf(workoutsToPdfLines([w], { title: w.name, owner: settings?.userName }), w.name),
                    'application/pdf',
                    w.name,
                  )
                  if (res !== 'cancelled') toast(res === 'downloaded' ? 'PDF heruntergeladen' : 'Training geteilt')
                } catch (err) {
                  toast(err instanceof Error ? err.message : 'Teilen fehlgeschlagen')
                }
              }}
              className="flex size-11 items-center justify-center rounded-xl bg-surface text-accent"
              aria-label="Training als PDF teilen"
            >
              <Share2 className="size-5" />
            </button>
            <button onClick={() => setDeleteOpen(true)} className="flex size-11 items-center justify-center rounded-xl bg-surface text-accent" aria-label="Training löschen">
              <Trash2 className="size-5" />
            </button>
          </div>
        }
      />
      <div className="space-y-3 px-4 pb-8 tabular-nums">
        <p className="px-1 text-sm text-muted">
          {state?.justFinished ? `${summary.workout.name} · ` : ''}
          {date}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Tile icon={<Clock />} value={formatDuration(summary.durationMs)} label="Dauer" />
          <Tile icon={<Dumbbell />} value={`${formatNumber(Math.round(kgToDisplay(summary.volume, unit)))} ${unit}`} label="Volumen" />
          <Tile icon={<Layers />} value={String(summary.setCount)} label="Sätze" />
          <Tile
            icon={summary.delta == null || Math.abs(summary.delta) <= 0.0005 ? <Minus /> : summary.delta > 0 ? <ArrowUp strokeWidth={2.75} /> : <ArrowDown strokeWidth={2.75} />}
            value={summary.delta == null ? '–' : formatDelta(summary.delta)}
            label="Leistung ggü. letztem Mal"
            tone={summary.delta == null ? undefined : summary.delta > 0.0005 ? 'up' : summary.delta < -0.0005 ? 'down' : undefined}
          />
        </div>
        {summary.records > 0 && (
          <div className="flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent/10 px-4 py-3">
            <Trophy className="size-5 text-accent" />
            <span className="text-sm font-semibold">
              {summary.records} {summary.records === 1 ? 'neuer Rekord' : 'neue Rekorde'}
            </span>
          </div>
        )}

        <FeedbackCard key={summary.workout.id} workout={summary.workout} />

        {next.length > 0 && (
          <details className="group rounded-2xl bg-surface p-3.5">
            <summary className="flex cursor-pointer list-none items-center justify-between font-bold [&::-webkit-details-marker]:hidden">
              Fürs nächste Mal
              <ChevronDown className="size-5 text-muted transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <ul className="mt-2 divide-y divide-surface-2">
              {next.map((n) => (
                <NextRow key={n.workoutExerciseId} n={n} unit={unit} />
              ))}
            </ul>
          </details>
        )}

        {rows.map((r) => {
          let workingNo = 0
          return (
            <section key={r.we.id} className="rounded-2xl bg-surface p-3.5">
              <h2 className="mb-1.5 flex items-baseline justify-between gap-2 font-bold">
                {r.name}
                {r.volume > 0 && !r.prev && <span className="shrink-0 text-sm font-semibold text-accent">{formatNumber(Math.round(kgToDisplay(r.volume, unit)))} {unit}</span>}
              </h2>
              {r.we.note && (
                <button onClick={() => { setNoteDraft(r.we.note ?? ''); setNoteFor({ we: r.we, name: r.name }) }} className="mb-1.5 block w-full text-left text-xs text-warn">
                  ✏️ {r.we.note}
                </button>
              )}
              {r.prev && (
                <div className={cmpGrid + ' pb-1 text-[11px] font-bold tracking-wider text-muted uppercase'}>
                  <span>Dieses Training</span>
                  <span>Letztes · {new Date(r.prev.date).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}</span>
                </div>
              )}
              <ul className="space-y-0.5 text-sm">
                {r.sets.map((s) => {
                  // Ohne Ziel (z. B. importierte Trainings) gibt es nichts zu erreichen – dann keine Farbe
                  const hit = s.targetReps == null ? undefined : (s.actualReps ?? 0) >= s.targetReps
                  const label = s.setType === 'warmup' ? 'W' : String(++workingNo)
                  const trendNow = s.setType === 'warmup' ? undefined : r.amounts[workingNo - 1]
                  // Nur was sich ggü. dem gleichen Satz vom letzten Mal geändert hat, wird eingefärbt.
                  // Wdh. zählen nur bei gleichem Gewicht – mehr Gewicht mit weniger Wdh. ist keine Verschlechterung.
                  const before = s.setType === 'warmup' ? undefined : r.prev?.sets[workingNo - 1]
                  const cmp = (a: number, b: number) => (a > b + 0.001 ? 'text-success' : a < b - 0.001 ? 'text-danger' : '')
                  const weightCls = before && r.kind !== 'time' ? cmp(s.actualWeight ?? 0, before.weight) : ''
                  const sameWeight = !!before && (r.kind === 'time' || Math.abs((s.actualWeight ?? 0) - before.weight) < 0.001)
                  const repsCls = before ? (sameWeight ? cmp(s.actualReps ?? 0, before.reps) : '') : s.setType === 'warmup' || hit === undefined ? '' : hit ? 'text-success' : 'text-warn'
                  const trendBefore = s.setType === 'warmup' ? undefined : r.prev?.amounts[workingNo - 1]
                  return (
                    <li key={s.id} className={r.prev ? cmpGrid : undefined}>
                      <button
                        onClick={() => setEditing({ set: s, we: r.we, name: r.name, kind: r.kind })}
                        className="flex min-w-0 items-center gap-2 rounded-lg py-1.5 text-left active:bg-surface-2"
                        aria-label={s.setType === 'warmup' ? 'Aufwärmsatz bearbeiten' : `Satz ${label} bearbeiten`}
                      >
                        <span className={`w-4 shrink-0 ${s.setType === 'warmup' ? 'text-accent' : 'text-muted'}`}>{s.setType === 'warmup' ? <Flame className="size-3.5" aria-label="Aufwärmsatz" /> : label}</span>
                        <span className="flex-1 font-semibold">
                          {r.kind !== 'time' && <span className={weightCls}>{formatLoad(r.kind, s.actualWeight, unit)}</span>}
                          {r.kind !== 'time' && ' × '}
                          <span className={repsCls}>{formatAmount(r.kind, s.actualReps)}</span>
                          {s.rir != null && <span className="ml-1.5 text-xs text-muted">RIR {s.rir}</span>}
                        </span>
                        {trendNow != null && <Trend now={trendNow} before={trendBefore} />}
                        {records.has(s.id) && <PrBadge />}
                        {s.targetReps != null && !r.prev && <span className="text-xs text-muted">
                          Ziel {r.kind === 'time' ? formatAmount(r.kind, s.targetReps) : `${formatLoad(r.kind, s.targetWeight, unit, true)} × ${s.targetReps}`}
                        </span>}
                        <Pencil className="size-3.5 shrink-0 text-muted/60" />
                      </button>
                      {r.prev && <PrevSet kind={r.kind} unit={unit} p={s.setType === 'warmup' ? undefined : r.prev.sets[workingNo - 1]} />}
                    </li>
                  )
                })}
                {/* Letztes Mal gab es mehr Sätze */}
                {r.prev?.sets.slice(workingNo).map((p, k) => (
                  <li key={`extra${k}`} className={cmpGrid}>
                    <span />
                    <PrevSet kind={r.kind} unit={unit} p={p} />
                  </li>
                ))}
              </ul>
              {r.prev && <TotalRow kind={r.kind} unit={unit} amounts={r.amounts} prev={r.prev} />}
              <div className="mt-2 flex gap-2">
                <button
                  onClick={() => setEditing({ we: r.we, name: r.name, kind: r.kind, last: r.sets[r.sets.length - 1] })}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-xs font-semibold text-muted active:bg-surface-2"
                >
                  <Plus className="size-3.5" /> Satz nachtragen
                </button>
                <button
                  onClick={() => { setNoteDraft(r.we.note ?? ''); setNoteFor({ we: r.we, name: r.name }) }}
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-xs font-semibold text-muted active:bg-surface-2"
                >
                  <NotebookPen className="size-3.5" /> {r.we.note ? 'Notiz ändern' : 'Notiz'}
                </button>
              </div>
            </section>
          )
        })}
        <p className="px-1 text-center text-xs text-muted">Tippe auf einen Satz, um ihn zu korrigieren.</p>

        {state?.justFinished && (
          <button onClick={() => navigate('/', { replace: true })} className="h-14 w-full rounded-2xl bg-accent text-base font-bold text-bg">
            Fertig
          </button>
        )}
      </div>

      <Sheet open={!!noteFor} onClose={() => setNoteFor(null)} title="Notiz">
        <p className="mb-2 text-sm text-muted">{noteFor?.name}</p>
        <textarea
          value={noteDraft}
          onChange={(e) => setNoteDraft(e.target.value)}
          placeholder="z. B. Schulter zwickt, Sitz Stufe 4"
          rows={3}
          maxLength={300}
          className="mb-3 w-full rounded-xl bg-surface-2 p-3 text-base outline-none"
        />
        <button
          onClick={async () => {
            if (!noteFor) return
            await setExerciseNote(noteFor.we.id, noteDraft)
            setNoteFor(null)
          }}
          className="h-14 w-full rounded-2xl bg-accent text-base font-bold text-bg"
        >
          Speichern
        </button>
      </Sheet>

      <EditSetSheet key={editing?.set?.id ?? editing?.we.id} editing={editing} unit={unit} onClose={() => setEditing(null)} onDeletedWorkout={() => navigate('/history', { replace: true })} />

      <ConfirmSheet
        open={deleteOpen}
        title="Training löschen?"
        text="Das Training wird aus dem Verlauf entfernt. Das beeinflusst auch die nächsten Progressionsvorschläge."
        confirmLabel="Löschen"
        danger
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          await discardWorkout(workoutId)
          toast('Training gelöscht')
          navigate('/history', { replace: true })
        }}
      />
    </>
  )
}

function NextRow({ n, unit }: { n: NextSuggestion; unit: 'kg' | 'lbs' }) {
  const s = n.suggestion
  const reps = n.kind === 'time' ? `${s.targetReps.join(' · ')} s` : s.targetReps.join(' · ')
  const load = formatLoad(n.kind, s.weight, unit)
  const hasLoad = n.kind === 'bodyweight' ? !!s.weight : n.kind === 'weight' && s.weight != null && s.weight > 0
  const bw = n.kind === 'bodyweight'
  let icon = <Equal className="size-4 text-muted" />
  let text = `Gleich bleiben${hasLoad ? ` bei ${load}` : ''} · Ziel ${reps}`
  if (s.type === 'weight_up') {
    icon = <ArrowUp className="size-4 text-suggest" strokeWidth={2.5} />
    text = `${bw ? ((s.weight ?? 0) <= 0 ? 'Weniger Unterstützung' : 'Mehr Zusatzgewicht') : 'Gewicht erhöhen'}: ${load} · Ziel ${reps}`
  } else if (s.type === 'reps_up') {
    icon = <ArrowUp className="size-4 text-suggest" strokeWidth={2.5} />
    text = `${n.kind === 'time' ? 'Zeit steigern' : 'Wdh. steigern'}${hasLoad ? ` bei ${load}` : ''} · Ziel ${reps}`
  } else if (s.type === 'weight_down') {
    icon = <ArrowDown className="size-4 text-warn" strokeWidth={2.5} />
    text = `${bw ? ((s.previousWeight ?? 0) <= 0 ? 'Mehr Unterstützung' : 'Weniger Zusatzgewicht') : 'Gewicht senken'}: ${load} · Technik/Erholung prüfen`
  }
  const color = s.type === 'weight_down' ? 'text-warn' : s.type === 'weight_up' || s.type === 'reps_up' ? 'text-blue-300' : 'text-muted'
  return (
    <li className="flex items-start gap-2.5 py-2">
      <span className="mt-0.5">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{n.name}</span>
        <span className={`block text-xs ${color}`}>{text}</span>
      </span>
      {s.type !== 'first' && <SuggestionInfo name={n.name} type={s.type} reason={s.reason} kind={n.kind} unit={unit} next={s.weight} />}
    </li>
  )
}

/** Bewertung (Sterne + Begründung) und Notiz zum Training – direkt bearbeitbar */
function FeedbackCard({ workout }: { workout: Workout }) {
  // Eine Textbox für Begründung und Notiz (ältere getrennte Begründungen werden übernommen)
  const initialNotes = [isImportNote(workout.notes) ? '' : workout.notes, workout.ratingNote].filter(Boolean).join(' – ')
  const [notes, setNotes] = useState(initialNotes)
  const rating = workout.rating
  return (
    <section className="rounded-2xl bg-surface p-3.5">
      <div className="flex items-center justify-between">
        <h2 className="font-bold">Bewertung</h2>
        <span className="text-sm font-semibold text-warn">{rating ? RATING_LABELS[rating] : ''}</span>
      </div>
      <div className="-ml-2">
        <StarRating value={rating} onChange={(v) => void setWorkoutFeedback(workout.id, { rating: v })} />
      </div>
      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        onBlur={() => notes.trim() !== initialNotes && void setWorkoutFeedback(workout.id, { notes, ratingNote: '' })}
        placeholder={rating ? 'Warum? Notiz zum Training (optional)' : 'Notiz zum Training (optional)'}
        rows={2}
        maxLength={500}
        className="mt-1 w-full rounded-xl bg-surface-2 p-3 text-base outline-none"
      />
    </section>
  )
}

function EditSetSheet({ editing, unit, onClose, onDeletedWorkout }: { editing: Editing | null; unit: 'kg' | 'lbs'; onClose: () => void; onDeletedWorkout: () => void }) {
  const set = editing?.set
  const adding = !!editing && !set
  const base = set ?? editing?.last
  const [weight, setWeight] = useState(base?.actualWeight ?? 0)
  const [reps, setReps] = useState(base?.actualReps ?? 0)
  const [rir, setRir] = useState<number | undefined>(set?.rir)
  const step = displayStep(editing?.we.weightStep || 2.5, unit)
  const kind = editing?.kind ?? 'weight'

  return (
    <Sheet open={!!editing} onClose={onClose} title={adding ? `Satz nachtragen · ${editing?.name}` : (editing?.name ?? 'Satz')}>
      <div className="space-y-3">
        {kind !== 'time' && (
          <div className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
            <span className="text-sm font-medium">{kind === 'bodyweight' ? `Zusatz ± (${unit})` : `Gewicht (${unit})`}</span>
            <Stepper
              label="Gewicht"
              value={kgToDisplay(weight, unit)}
              step={step}
              min={kgToDisplay(minWeight(kind), unit)}
              max={1000}
              decimal
              stack={kind === 'weight' ? editing?.we.weightSteps?.map((w) => kgToDisplay(w, unit)) : undefined}
              onChange={(v) => setWeight(displayToKg(v, unit))}
            />
          </div>
        )}
        <div className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
          <span className="text-sm font-medium">{kind === 'time' ? 'Sekunden' : 'Wiederholungen'}</span>
          <Stepper label={kind === 'time' ? 'Sekunden' : 'Wiederholungen'} value={reps} step={kind === 'time' ? 5 : 1} min={0} max={kind === 'time' ? 3600 : 100} onChange={setReps} />
        </div>
        {(adding || set?.setType !== 'warmup') && (
          <div className="flex items-center gap-1.5">
            <span className="w-12 pl-1 text-[11px] font-bold tracking-wider text-muted">RIR</span>
            {[0, 1, 2, 3].map((v) => (
              <button
                key={v}
                onClick={() => setRir(rir === v ? undefined : v)}
                className={`h-10 flex-1 rounded-xl text-sm font-bold ${rir === v ? 'bg-text text-bg' : 'bg-surface-2 text-muted'}`}
              >
                {v === 3 ? '3+' : v}
              </button>
            ))}
          </div>
        )}
        <button
          onClick={async () => {
            const input = { weight: kind === 'time' ? undefined : weight, reps, rir }
            if (editing && !set) {
              await addFinishedSet(editing.we.id, input)
              toast('Satz nachgetragen')
            } else if (set) {
              await updateFinishedSet(set.id, input)
              toast('Satz korrigiert')
            }
            onClose()
          }}
          className="h-14 w-full rounded-2xl bg-accent text-base font-bold text-bg"
        >
          Speichern
        </button>
        {!adding && <button
          onClick={async () => {
            if (!set) return
            const { workoutDeleted } = await deleteFinishedSet(set.id)
            toast('Satz gelöscht')
            onClose()
            if (workoutDeleted) onDeletedWorkout()
          }}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-warn"
        >
          <Trash2 className="size-4" /> Satz löschen
        </button>}
      </div>
    </Sheet>
  )
}

function Tile({ icon, value, label, tone }: { icon: ReactNode; value: string; label: string; tone?: 'up' | 'down' }) {
  const color = tone === 'up' ? 'text-success' : tone === 'down' ? 'text-danger' : ''
  return (
    <div className="rounded-2xl bg-surface p-3">
      <div className={`flex items-center gap-2 text-xl font-extrabold ${color}`}>
        <span className={`flex shrink-0 [&>svg]:size-5 ${color || 'text-accent'}`}>{icon}</span>
        {value}
      </div>
      <div className="mt-0.5 text-[11px] text-muted">{label}</div>
    </div>
  )
}

const cmpGrid = 'grid grid-cols-2 items-center gap-3'

/** Satz vom letzten Training (rechte Spalte) */
function PrevSet({ kind, unit, p, no }: { kind: LoadKind; unit: 'kg' | 'lbs'; p: PerformedSet | undefined; no?: number }) {
  if (!p) return <span />
  return (
    <span className="flex items-center gap-2 py-1.5 text-muted">
      {no != null && <span className="w-4 shrink-0">{no}</span>}
      {kind === 'time' ? formatAmount(kind, p.reps) : `${formatLoad(kind, p.weight, unit)} × ${p.reps}`}
    </span>
  )
}

/** Gesamtvolumen (bzw. -zeit) beider Trainings nebeneinander, links mit Veränderung und Pfeil */
function TotalRow({ kind, unit, amounts, prev }: { kind: LoadKind; unit: 'kg' | 'lbs'; amounts: number[]; prev: { amounts: number[] } }) {
  const total = amounts.reduce((a, b) => a + b, 0)
  const prevTotal = prev.amounts.reduce((a, b) => a + b, 0)
  const fmt = (v: number) => (kind === 'time' ? `${formatNumber(v)} s` : `${formatNumber(Math.round(kgToDisplay(v, unit)))} ${unit}`)
  const change = prevTotal > 0 ? (total - prevTotal) / prevTotal : null
  return (
    <div className={cmpGrid + ' mt-1.5 border-t border-surface-2 pt-2 text-sm'}>
      <div>
        <p className="text-[11px] font-bold tracking-wider text-muted uppercase">Gesamt{kind === 'time' ? 'zeit' : 'volumen'}</p>
        <p className={`flex items-center gap-1.5 font-bold ${total < prevTotal - 0.005 ? 'text-danger' : 'text-success'}`}>
          {fmt(total)}
          <Trend now={total} before={prevTotal} />
          {change != null && Math.abs(change) >= 0.0005 && <span className={`text-xs font-semibold ${change > 0 ? 'text-success' : 'text-danger'}`}>{formatDelta(change)}</span>}
        </p>
      </div>
      <div>
        <p className="text-[11px] font-bold tracking-wider text-muted uppercase">Gesamt{kind === 'time' ? 'zeit' : 'volumen'}</p>
        <p className="font-semibold text-muted">{fmt(prevTotal)}</p>
      </div>
    </div>
  )
}

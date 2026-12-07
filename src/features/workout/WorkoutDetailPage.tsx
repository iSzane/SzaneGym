import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Equal, Pencil, Trash2, Trophy } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { ConfirmSheet, Sheet } from '@/components/ui/Sheet'
import { Stepper } from '@/components/ui/Stepper'
import { toast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import { useSettings } from '@/db/settings'
import { workoutSummaries } from '@/db/stats'
import type { WorkoutExercise, WorkoutSet } from '@/db/types'
import { deleteFinishedSet, discardWorkout, getExerciseSets, nextSuggestions, updateFinishedSet, type NextSuggestion } from '@/db/workouts'
import { displayStep, displayToKg, formatNumber, kgToDisplay } from '@/lib/format'
import { formatDelta, formatDuration } from './formatStats'

interface Editing {
  set: WorkoutSet
  we: WorkoutExercise
  name: string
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

  const data = useLiveQuery(async () => {
    const summary = (await workoutSummaries()).find((s) => s.workout.id === workoutId)
    if (!summary) return null
    const wes = await db.workoutExercises.where('workoutId').equals(workoutId).sortBy('orderIndex')
    const exs = await db.exercises.bulkGet(wes.map((we) => we.exerciseId))
    const records = new Set((await db.personalRecords.toArray()).map((r) => r.workoutSetId))
    const rows = await Promise.all(
      wes.map(async (we, i) => ({ we, name: exs[i]?.name ?? '?', sets: (await getExerciseSets(we.id)).filter((s) => s.completedAt) })),
    )
    return { summary, rows, records, next: await nextSuggestions(workoutId) }
  }, [workoutId])

  if (data === undefined) return null
  if (data === null) {
    // Letzter Satz gelöscht → Training existiert nicht mehr
    return (
      <>
        <PageHeader title="Training" backTo="/progress" />
        <p className="p-6 text-center text-muted">Dieses Training existiert nicht mehr.</p>
      </>
    )
  }

  const { summary, rows, records, next } = data
  const date = new Date(summary.workout.startedAt).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
  const w = (kg: number | undefined) => (kg == null ? '–' : formatNumber(Math.round(kgToDisplay(kg, unit) * 10) / 10))

  return (
    <>
      <PageHeader
        title={state?.justFinished ? 'Geschafft! 💪' : summary.workout.name}
        backTo={state?.justFinished ? '/' : (state?.back ?? '/progress')}
        action={
          <button onClick={() => setDeleteOpen(true)} className="flex size-11 items-center justify-center rounded-xl bg-surface text-muted" aria-label="Training löschen">
            <Trash2 className="size-5" />
          </button>
        }
      />
      <div className="space-y-3 px-4 pb-8 tabular-nums">
        <p className="px-1 text-sm text-muted">
          {state?.justFinished ? `${summary.workout.name} · ` : ''}
          {date}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Tile value={formatDuration(summary.durationMs)} label="Dauer" />
          <Tile value={`${formatNumber(Math.round(kgToDisplay(summary.volume, unit)))} ${unit}`} label="Volumen" />
          <Tile value={String(summary.setCount)} label="Sätze" />
          <Tile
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

        {next.length > 0 && (
          <section className="rounded-2xl bg-surface p-3.5">
            <h2 className="mb-2 font-bold">Fürs nächste Mal</h2>
            <ul className="divide-y divide-surface-2">
              {next.map((n) => (
                <NextRow key={n.workoutExerciseId} n={n} w={w} unit={unit} />
              ))}
            </ul>
          </section>
        )}

        {rows.map((r) => {
          let workingNo = 0
          return (
            <section key={r.we.id} className="rounded-2xl bg-surface p-3.5">
              <h2 className="mb-1.5 font-bold">{r.name}</h2>
              <ul className="space-y-0.5 text-sm">
                {r.sets.map((s) => {
                  const hit = (s.actualReps ?? 0) >= (s.targetReps ?? 0)
                  const label = s.setType === 'warmup' ? 'W' : String(++workingNo)
                  return (
                    <li key={s.id}>
                      <button
                        onClick={() => setEditing({ set: s, we: r.we, name: r.name })}
                        className="flex w-full items-center gap-3 rounded-lg py-1.5 text-left active:bg-surface-2"
                        aria-label={`Satz ${label} bearbeiten`}
                      >
                        <span className="w-5 text-muted">{label}</span>
                        <span className="flex-1 font-semibold">
                          {w(s.actualWeight)} {unit} × <span className={s.setType === 'warmup' ? '' : hit ? 'text-success' : 'text-warn'}>{s.actualReps}</span>
                          {s.rir != null && <span className="ml-1.5 text-xs text-muted">RIR {s.rir}</span>}
                        </span>
                        {records.has(s.id) && <Trophy className="size-4 text-accent" aria-label="Rekord" />}
                        <span className="text-xs text-muted">
                          Ziel {w(s.targetWeight)} × {s.targetReps ?? '–'}
                        </span>
                        <Pencil className="size-3.5 text-muted/60" />
                      </button>
                    </li>
                  )
                })}
              </ul>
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

      <EditSetSheet key={editing?.set.id} editing={editing} unit={unit} onClose={() => setEditing(null)} onDeletedWorkout={() => navigate('/progress', { replace: true })} />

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
          navigate('/progress', { replace: true })
        }}
      />
    </>
  )
}

function NextRow({ n, w, unit }: { n: NextSuggestion; w: (kg: number | undefined) => string; unit: string }) {
  const s = n.suggestion
  const reps = s.targetReps.join(' · ')
  const kg = s.weight != null && s.weight > 0
  let icon = <Equal className="size-4 text-muted" />
  let text = `Gleich bleiben${kg ? ` bei ${w(s.weight)} ${unit}` : ''} · Ziel ${reps}`
  if (s.type === 'weight_up') {
    icon = <ArrowUp className="size-4 text-suggest" strokeWidth={2.5} />
    text = `Gewicht erhöhen auf ${w(s.weight)} ${unit} · Ziel ${reps}`
  } else if (s.type === 'reps_up') {
    icon = <ArrowUp className="size-4 text-suggest" strokeWidth={2.5} />
    text = `Wdh. steigern${kg ? ` bei ${w(s.weight)} ${unit}` : ''} · Ziel ${reps}`
  } else if (s.type === 'weight_down') {
    icon = <ArrowDown className="size-4 text-warn" strokeWidth={2.5} />
    text = `Gewicht senken auf ${w(s.weight)} ${unit} · Technik/Erholung prüfen`
  }
  const color = s.type === 'weight_down' ? 'text-warn' : s.type === 'weight_up' || s.type === 'reps_up' ? 'text-blue-300' : 'text-muted'
  return (
    <li className="flex items-start gap-2.5 py-2">
      <span className="mt-0.5">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{n.name}</span>
        <span className={`block text-xs ${color}`}>{text}</span>
      </span>
    </li>
  )
}

function EditSetSheet({ editing, unit, onClose, onDeletedWorkout }: { editing: Editing | null; unit: 'kg' | 'lbs'; onClose: () => void; onDeletedWorkout: () => void }) {
  const set = editing?.set
  const [weight, setWeight] = useState(set?.actualWeight ?? 0)
  const [reps, setReps] = useState(set?.actualReps ?? 0)
  const [rir, setRir] = useState<number | undefined>(set?.rir)
  const step = displayStep(editing?.we.weightStep || 2.5, unit)

  return (
    <Sheet open={!!editing} onClose={onClose} title={editing?.name ?? 'Satz'}>
      <div className="space-y-3">
        <div className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
          <span className="text-sm font-medium">Gewicht ({unit})</span>
          <Stepper label="Gewicht" value={kgToDisplay(weight, unit)} step={step} min={0} max={1000} decimal onChange={(v) => setWeight(displayToKg(v, unit))} />
        </div>
        <div className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
          <span className="text-sm font-medium">Wiederholungen</span>
          <Stepper label="Wiederholungen" value={reps} min={0} max={100} onChange={setReps} />
        </div>
        {set?.setType !== 'warmup' && (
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
            if (!set) return
            await updateFinishedSet(set.id, { weight, reps, rir })
            toast('Satz korrigiert')
            onClose()
          }}
          className="h-14 w-full rounded-2xl bg-accent text-base font-bold text-bg"
        >
          Speichern
        </button>
        <button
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
        </button>
      </div>
    </Sheet>
  )
}

function Tile({ value, label, tone }: { value: string; label: string; tone?: 'up' | 'down' }) {
  return (
    <div className="rounded-2xl bg-surface p-3">
      <div className={`text-xl font-extrabold ${tone === 'up' ? 'text-success' : tone === 'down' ? 'text-warn' : ''}`}>{value}</div>
      <div className="mt-0.5 text-[11px] text-muted">{label}</div>
    </div>
  )
}

import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import { createCustomExercise, updateCustomExercise } from '@/db/exercises'
import { addExerciseToDay } from '@/db/plans'
import { EQUIPMENT, MUSCLES, type Equipment, type Exercise, type ExerciseCategory, type ExerciseType, type Muscle } from '@/db/types'
import { addExerciseToWorkout, getRunningWorkout, swapWorkoutExercise } from '@/db/workouts'
import { useSettings } from '@/db/settings'
import { weightStepOptions } from '@/lib/weightSteps'
import { DEFAULT_WEIGHT_STEP, EQUIPMENT_LABELS, MUSCLE_LABELS } from '@/lib/labels'

/** Neue eigene Übung anlegen – oder (mit /exercises/:exerciseId/edit) eine bestehende bearbeiten. */
export function NewExercisePage() {
  const { exerciseId } = useParams()
  const existing = useLiveQuery(async () => (exerciseId ? ((await db.exercises.get(exerciseId)) ?? null) : undefined), [exerciseId])
  if (exerciseId && existing === undefined) return null
  if (exerciseId && (!existing || !existing.isCustom)) {
    return (
      <>
        <PageHeader title="Übung" backTo="/exercises" />
        <p className="p-6 text-center text-muted">Diese Übung kann nicht bearbeitet werden.</p>
      </>
    )
  }
  return <ExerciseForm existing={existing ?? undefined} />
}

function ExerciseForm({ existing }: { existing?: Exercise }) {
  const navigate = useNavigate()
  const unit = useSettings()?.unit ?? 'kg'
  const [params] = useSearchParams()
  const planId = params.get('plan')
  const dayId = params.get('day')
  const wo = params.get('wo') // 'add' | 'swap:<workoutExerciseId>'
  const back = existing ? '/exercises' : wo ? `/workout/add${wo.startsWith('swap:') ? `?swap=${wo.slice(5)}` : ''}` : planId && dayId ? `/plans/${planId}/days/${dayId}/add` : '/exercises'

  const [name, setName] = useState(existing?.name ?? '')
  const [primary, setPrimary] = useState<Muscle | null>(existing?.primaryMuscle ?? null)
  const [secondary, setSecondary] = useState<Muscle[]>(existing?.secondaryMuscles ?? [])
  const [equipment, setEquipment] = useState<Equipment>(existing?.equipment ?? 'machine')
  const [category, setCategory] = useState<ExerciseCategory>(existing?.category ?? 'compound')
  const [cue, setCue] = useState(existing?.cue ?? '')
  // Körpergewichtsübungen: Wdh. oder Sekunden (Halteübung wie Plank)
  const [timed, setTimed] = useState(existing?.type === 'time')
  const [step, setStep] = useState<number>(existing?.defaultWeightStep ?? DEFAULT_WEIGHT_STEP.machine)
  const [stepTouched, setStepTouched] = useState(!!existing)

  const valid = name.trim().length > 1 && primary

  const pickEquipment = (e: Equipment) => {
    setEquipment(e)
    if (!stepTouched) setStep(DEFAULT_WEIGHT_STEP[e])
  }

  const save = async () => {
    if (!valid) return
    const type: ExerciseType = equipment === 'bodyweight' ? (timed ? 'time' : 'reps') : 'weight_reps'
    const input = { name, primaryMuscle: primary, secondaryMuscles: secondary, equipment, category, cue, type }
    if (existing) {
      await updateCustomExercise(existing.id, { ...input, defaultWeightStep: step })
      toast('Gespeichert')
      navigate('/exercises', { replace: true })
      return
    }
    const exercise = await createCustomExercise(input)
    if (step !== DEFAULT_WEIGHT_STEP[equipment]) await db.exercises.update(exercise.id, { defaultWeightStep: step })
    if (wo) {
      const running = await getRunningWorkout()
      if (running) {
        const we = wo.startsWith('swap:') ? await swapWorkoutExercise(wo.slice(5), exercise.id) : await addExerciseToWorkout(running.id, exercise.id)
        toast(`${exercise.name} angelegt und hinzugefügt`)
        navigate('/workout', { replace: true, state: { focus: we.id } })
        return
      }
    }
    if (planId && dayId) {
      await addExerciseToDay(dayId, exercise)
      toast(`${exercise.name} angelegt und hinzugefügt`)
      navigate(`/plans/${planId}/days/${dayId}`, { replace: true })
    } else {
      toast(`${exercise.name} angelegt`)
      navigate('/exercises', { replace: true })
    }
  }

  const [moreOpen, setMoreOpen] = useState(false)
  const showStep = equipment !== 'bodyweight'

  return (
    <>
      <PageHeader title={existing ? 'Übung bearbeiten' : 'Eigene Übung'} backTo={back} />
      <form
        className="space-y-3 px-4 pb-6"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <Field label="Name">
          <input
            autoFocus={!existing}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="z. B. Hackenschmidt (Gym XY)"
            maxLength={80}
            className="h-12 w-full rounded-xl bg-surface px-3 text-base outline-none"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Hauptmuskel">
            <Select
              value={primary ?? ''}
              placeholder="Wählen …"
              options={MUSCLES.map((m) => [m, MUSCLE_LABELS[m]])}
              onChange={(m) => {
                setPrimary(m)
                setSecondary((x) => x.filter((y) => y !== m))
              }}
            />
          </Field>
          <Field label="Equipment">
            <Select value={equipment} options={EQUIPMENT.map((e) => [e, EQUIPMENT_LABELS[e]])} onChange={pickEquipment} />
          </Field>
          {equipment === 'bodyweight' && (
            <Field label="Erfassung">
              <Select
                value={timed ? 'time' : 'reps'}
                options={[
                  ['reps', 'Wiederholungen'],
                  ['time', 'Sekunden (Halteübung)'],
                ]}
                onChange={(v) => setTimed(v === 'time')}
              />
            </Field>
          )}
          <Field label="Art">
            <Select
              value={category}
              options={[
                ['compound', 'Grundübung'],
                ['isolation', 'Isolationsübung'],
              ]}
              onChange={setCategory}
            />
          </Field>
          {showStep && (
            <Field label="Gewichtsschritt">
              <Select
                value={String(step)}
                options={weightStepOptions(step, unit).map((o) => [String(o.kg), o.label])}
                onChange={(w) => {
                  setStep(Number(w))
                  setStepTouched(true)
                }}
              />
            </Field>
          )}
        </div>

        <Field label="Weitere Muskeln (optional)">
          <button type="button" onClick={() => setMoreOpen(true)} className="flex h-12 w-full items-center justify-between gap-2 rounded-xl bg-surface px-3 text-left text-base">
            <span className={`truncate ${secondary.length ? '' : 'text-muted'}`}>
              {secondary.length ? secondary.map((m) => MUSCLE_LABELS[m]).join(', ') : 'Keine'}
            </span>
            <ChevronDown className="size-4 shrink-0 text-muted" />
          </button>
        </Field>

        <Field label="Ausführungshinweis (optional)">
          <input
            value={cue}
            onChange={(e) => setCue(e.target.value)}
            maxLength={200}
            placeholder="z. B. Sitz Stufe 4, Füße hoch"
            className="h-12 w-full rounded-xl bg-surface px-3 text-base outline-none"
          />
        </Field>

        <button type="submit" disabled={!valid} className="h-14 w-full rounded-2xl bg-accent font-semibold text-bg disabled:opacity-40">
          {existing ? 'Speichern' : planId || wo ? 'Anlegen und hinzufügen' : 'Übung anlegen'}
        </button>
      </form>

      <Sheet open={moreOpen} onClose={() => setMoreOpen(false)} title="Weitere Muskeln">
        <div className="grid grid-cols-3 gap-2">
          {MUSCLES.filter((m) => m !== primary).map((m) => {
            const on = secondary.includes(m)
            return (
              <button
                type="button"
                key={m}
                onClick={() => setSecondary((x) => (on ? x.filter((y) => y !== m) : [...x, m]))}
                className={`h-11 rounded-xl px-1 text-[13px] font-semibold ${on ? 'bg-accent text-bg' : 'bg-surface-2 text-muted'}`}
              >
                {MUSCLE_LABELS[m]}
              </button>
            )
          })}
        </div>
        <button type="button" onClick={() => setMoreOpen(false)} className="mt-4 h-12 w-full rounded-xl bg-surface-2 font-semibold">
          Fertig
        </button>
      </Sheet>
    </>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="mb-1 px-1 text-xs font-medium text-muted">{label}</div>
      {children}
    </div>
  )
}

/** Auswahlfeld mit der nativen Auswahl des Handys (Dropdown) */
function Select<T extends string>({
  value,
  options,
  onChange,
  placeholder,
}: {
  value: T | ''
  options: [T, string][]
  onChange: (v: T) => void
  placeholder?: string
}) {
  return (
    <div className="relative">
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className={`h-12 w-full appearance-none rounded-xl bg-surface px-3 pr-8 text-base outline-none [color-scheme:dark] ${value === '' ? 'text-muted' : ''}`}
      >
        {placeholder && value === '' && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {options.map(([v, label]) => (
          <option key={v} value={v}>
            {label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted" />
    </div>
  )
}

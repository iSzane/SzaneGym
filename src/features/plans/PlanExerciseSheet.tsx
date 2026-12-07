import { useLiveQuery } from 'dexie-react-hooks'
import { Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { NumberInput } from '@/components/ui/NumberInput'
import { Sheet } from '@/components/ui/Sheet'
import { db } from '@/db/db'
import { removePlanExercise, updatePlanExercise } from '@/db/plans'
import { useSettings } from '@/db/settings'
import type { PlanExercise, ProgressionTrigger } from '@/db/types'
import { loadKind, minWeight } from '@/domain/load'
import { displayStep, displayToKg, formatNumber, formatRest, kgToDisplay } from '@/lib/format'

const TRIGGERS: [ProgressionTrigger, string, string][] = [
  ['majority', 'Mehrheit', 'Mind. die Hälfte der Sätze (1 von 2, 2 von 3) erreicht das Wdh.-Maximum'],
  ['all_sets', 'Alle', 'Jeder Satz erreicht das Wdh.-Maximum'],
  ['first_set', 'Erster', 'Der erste Satz erreicht das Wdh.-Maximum'],
]
const WEIGHT_STEPS = [1, 1.25, 2, 2.5, 5]

/** Einstellungen einer Übung im Plan – Änderungen werden sofort gespeichert. */
export function PlanExerciseSheet({ planExerciseId, onClose }: { planExerciseId: string | null; onClose: () => void }) {
  const settings = useSettings()
  const data = useLiveQuery(async () => {
    if (!planExerciseId) return null
    const pe = await db.planExercises.get(planExerciseId)
    if (!pe) return null
    return { pe, exercise: await db.exercises.get(pe.exerciseId) }
  }, [planExerciseId])

  const open = !!planExerciseId && !!data
  if (!data) return <Sheet open={false} onClose={onClose}>{null}</Sheet>

  const { pe, exercise } = data
  const unit = settings?.unit ?? 'kg'
  const set = (changes: Partial<PlanExercise>) => void updatePlanExercise(pe.id, changes)
  const kind = loadKind(exercise)
  const time = kind === 'time'
  const isBodyweight = kind === 'bodyweight'
  const weightStepDisplay = displayStep(pe.weightStep || 2.5, unit)

  return (
    <Sheet open={open} onClose={onClose} title={exercise?.name ?? 'Übung'}>
      {exercise?.cue && <p className="mb-4 text-sm text-muted">{exercise.cue}</p>}

      <div className="grid grid-cols-2 gap-2">
        <Tile label="Sätze">
          <MiniStepper value={pe.sets} min={1} max={10} label="Sätze" onChange={(v) => set({ sets: v })} />
        </Tile>
        <Tile label="Pause">
          <MiniStepper value={pe.restSeconds} step={15} min={15} max={600} label="Pause" format={formatRest} onChange={(v) => set({ restSeconds: v })} />
        </Tile>
        <Tile label={time ? 'Sek. min' : 'Wdh. min'}>
          <MiniStepper value={pe.repMin} min={1} max={time ? 600 : 50} step={time ? 5 : 1} label={time ? 'Sekunden minimal' : 'Wiederholungen minimal'} onChange={(v) => set({ repMin: v, repMax: Math.max(v, pe.repMax) })} />
        </Tile>
        <Tile label={time ? 'Sek. max' : 'Wdh. max · dann ↑'}>
          <MiniStepper value={pe.repMax} min={1} max={time ? 600 : 50} step={time ? 5 : 1} label={time ? 'Sekunden maximal' : 'Wiederholungen maximal'} onChange={(v) => set({ repMax: v, repMin: Math.min(v, pe.repMin) })} />
        </Tile>
        {!time && (
          <Tile label={isBodyweight ? `Zusatz / Unterst. (${unit})` : `Startgewicht (${unit})`}>
            {pe.startWeight == null ? (
              <button
                className="h-8 w-full rounded-lg bg-border text-sm font-semibold"
                onClick={() =>
                  isBodyweight
                    ? // Ohne Gewichtsschritt gäbe es keine Steigerung der Zusatzlast/Unterstützung
                      set({ startWeight: 0, weightStep: pe.weightStep || 2.5 })
                    : set({ startWeight: displayToKg(unit === 'kg' ? 20 : 45, unit) })
                }
              >
                Festlegen
              </button>
            ) : (
              <MiniStepper
                value={kgToDisplay(pe.startWeight, unit)}
                step={weightStepDisplay}
                min={kgToDisplay(minWeight(kind), unit)}
                max={1000}
                label="Startgewicht"
                decimal
                onChange={(v) => set({ startWeight: displayToKg(v, unit) })}
              />
            )}
          </Tile>
        )}
        {!time && (
          <Tile label="Aufwärmsätze">
            <MiniStepper value={pe.warmupSets ?? 0} min={0} max={5} label="Aufwärmsätze" onChange={(v) => set({ warmupSets: v })} />
          </Tile>
        )}
        {settings?.showRir && (
          <Tile label="Ziel-RIR">
            <MiniStepper value={pe.targetRir} min={0} max={5} label="Ziel-RIR" onChange={(v) => set({ targetRir: v })} />
          </Tile>
        )}
      </div>

      {!time && (
        <Section title={isBodyweight ? 'Schritt für Zusatz / Unterstützung' : 'Gewichtsschritt für Steigerungen'}>
          <div className="flex flex-wrap gap-2">
            {WEIGHT_STEPS.map((s) => (
              <button
                key={s}
                onClick={() => set({ weightStep: s })}
                className={`h-10 min-w-14 rounded-full px-3 text-sm font-medium ${pe.weightStep === s ? 'bg-accent text-bg' : 'bg-surface-2 text-muted'}`}
              >
                {formatNumber(s)} kg
              </button>
            ))}
          </div>
        </Section>
      )}

      {!time && (
      <Section title="Gewichtserhöhung vorschlagen, wenn …">
        <div className="mb-2 flex rounded-xl bg-surface-2 p-1">
          {TRIGGERS.map(([v, label]) => (
            <button
              key={v}
              onClick={() => set({ progressionTrigger: v })}
              className={`h-10 flex-1 rounded-lg text-sm font-medium ${pe.progressionTrigger === v ? 'bg-accent text-bg' : 'text-muted'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">{TRIGGERS.find(([v]) => v === pe.progressionTrigger)?.[2]}</p>
      </Section>
      )}

      <Section title="Notiz">
        <textarea
          defaultValue={pe.notes}
          key={pe.id}
          onBlur={(e) => e.target.value !== pe.notes && set({ notes: e.target.value })}
          placeholder="z. B. Sitz Stufe 4"
          rows={2}
          maxLength={300}
          className="w-full rounded-xl bg-surface-2 p-3 text-base outline-none"
        />
      </Section>

      <button
        onClick={async () => {
          await removePlanExercise(pe.id)
          onClose()
        }}
        className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl text-warn"
      >
        <Trash2 className="size-5" /> Aus dem Tag entfernen
      </button>
    </Sheet>
  )
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-[14px] bg-surface-2 px-2.5 py-2">
      <span className="text-[10px] font-bold tracking-wider text-muted uppercase">{label}</span>
      {children}
    </div>
  )
}

function MiniStepper({
  value,
  onChange,
  step = 1,
  min = 0,
  max = 999,
  format,
  decimal = false,
  label,
}: {
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
  /** Eigene Anzeige (z. B. 2:30) – dann nur per −/+ änderbar, sonst per Tastatur überschreibbar */
  format?: (v: number) => string
  decimal?: boolean
  label: string
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100))
  const btn = 'flex size-8 items-center justify-center rounded-[9px] bg-border text-lg active:bg-muted/40 disabled:opacity-30'
  return (
    <div className="flex items-center justify-between tabular-nums" role="group" aria-label={label}>
      <button type="button" className={btn} disabled={value <= min} aria-label={`${label} verringern`} onClick={() => onChange(clamp(value - step))}>
        −
      </button>
      {format ? (
        <span className="text-lg font-extrabold">{format(value)}</span>
      ) : (
        <NumberInput label={label} value={value} min={min} max={max} decimal={decimal} onChange={onChange} className="mx-1 h-8 text-lg font-extrabold" />
      )}
      <button type="button" className={btn} disabled={value >= max} aria-label={`${label} erhöhen`} onClick={() => onChange(clamp(value + step))}>
        +
      </button>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-5">
      <h3 className="mb-2 text-sm font-medium text-muted">{title}</h3>
      {children}
    </section>
  )
}

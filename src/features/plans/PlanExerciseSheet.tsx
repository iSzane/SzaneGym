import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeftRight, Plus, Trash2 } from 'lucide-react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { NumberInput } from '@/components/ui/NumberInput'
import { Sheet } from '@/components/ui/Sheet'
import { db } from '@/db/db'
import { toastUndo } from '@/components/ui/Toast'
import { removePlanExercise, restorePlanExercise, updatePlanExercise } from '@/db/plans'
import { useSettings } from '@/db/settings'
import { syncPlanStartWeights } from '@/db/workouts'
import type { PlanExercise, SetPlan } from '@/db/types'
import { loadKind, minWeight } from '@/domain/load'
import { loadSteps, nearestStep, stackMove } from '@/domain/machines'
import { displayStep, displayToKg, formatRest, kgToDisplay } from '@/lib/format'
import { exerciseParts } from '@/lib/exerciseName'
import { weightStepOptions } from '@/lib/weightSteps'

/** Einstellungen einer Übung im Plan – Änderungen werden sofort gespeichert. */
export function PlanExerciseSheet({ planExerciseId, onClose }: { planExerciseId: string | null; onClose: () => void }) {
  const settings = useSettings()
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    if (!planExerciseId) return null
    const pe = await db.planExercises.get(planExerciseId)
    if (!pe) return null
    const day = await db.planDays.get(pe.planDayId)
    const machines = await db.machines.orderBy('name').toArray()
    // Weitere Tage desselben Plans mit dieser Übung
    const siblings = (await db.planExercises.where('exerciseId').equals(pe.exerciseId).toArray()).filter((x) => x.planDayId !== pe.planDayId)
    const otherDays = (await db.planDays.bulkGet([...new Set(siblings.map((x) => x.planDayId))])).filter((d) => d && d.planId === day?.planId).map((d) => d!.name)
    return { pe, otherDays, planId: day?.planId ?? '', exercise: await db.exercises.get(pe.exerciseId), machines }
  }, [planExerciseId])

  const open = !!planExerciseId && !!data
  if (!data) return <Sheet open={false} onClose={onClose}>{null}</Sheet>

  const { pe, exercise, planId } = data
  const unit = settings?.unit ?? 'kg'
  const set = (changes: Partial<PlanExercise>) => void updatePlanExercise(pe.id, changes)
  const kind = loadKind(exercise)
  const time = kind === 'time'
  const isBodyweight = kind === 'bodyweight'
  const weightStepDisplay = displayStep(pe.weightStep || 2.5, unit)
  // Gerät mit Stufen: −/+ springen auf die echten Stufen (inkl. Zusatzstifte)
  const machine = pe.machineId ? data.machines.find((m) => m.id === pe.machineId) : undefined
  // Körpergewicht am Gerät = Unterstützung (negativ, siehe loadSteps)
  const machineStack = machine && !time ? loadSteps(machine.weights, machine.addOns, isBodyweight).map((w) => kgToDisplay(w, unit)) : undefined
  const stack = machineStack && machineStack.length > 1 ? machineStack : undefined
  // Vorschlag beim „Festlegen“: 20 kg bzw. 45 lbs – am Gerät die nächstliegende Stufe
  const defaultWeight = () => displayToKg(stack ? nearestStep(stack, unit === 'kg' ? 20 : 45) : unit === 'kg' ? 20 : 45, unit)
  const plans = pe.setPlans
  const perSet = !!plans
  // Einzelne Sätze speichern; Satzzahl und Wdh.-Bereich der Übung folgen den Einzelvorgaben
  const saveSets = (next: SetPlan[]) =>
    set({ setPlans: next, sets: next.length, repMin: Math.min(...next.map((p) => p.repMin)), repMax: Math.max(...next.map((p) => p.repMax)) })
  const changeSet = (i: number, changes: Partial<SetPlan>) => saveSets(plans!.map((p, j) => (j === i ? { ...p, ...changes } : p)))
  const addPlanSet = () => saveSets([...plans!, { ...plans![plans!.length - 1]! }].slice(0, 10))
  const removePlanSet = (i: number) => (plans!.length > 1 ? saveSets(plans!.filter((_, j) => j !== i)) : undefined)

  return (
    <Sheet open={open} onClose={onClose} title={exerciseParts(exercise).title} subtitle={exerciseParts(exercise).sub}>
      {exercise?.cue && <p className="mb-4 text-sm text-muted">{exercise.cue}</p>}

      <button
        onClick={() => {
          onClose()
          navigate(`/plans/${planId}/days/${pe.planDayId}/add?swap=${pe.id}`)
        }}
        className="mb-4 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-surface-2 text-sm font-semibold text-accent"
      >
        <ArrowLeftRight className="size-4" /> Übung tauschen
      </button>

      {data.otherDays.length > 0 && !time && (
        <p className="mb-3 text-xs text-muted">
          {isBodyweight ? 'Zusatzgewicht und Gewichtsschritt' : 'Gewicht, Gewichtsschritt und Gerät'} gelten für diese Übung auch an: {data.otherDays.join(', ')}. Sätze, Wdh., Pause und Aufwärmsätze stellst du je Tag ein.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        {!perSet && (
          <Tile label="Sätze">
            <MiniStepper value={pe.sets} min={1} max={10} label="Sätze" onChange={(v) => set({ sets: v })} />
          </Tile>
        )}
        <Tile label="Pause">
          <MiniStepper value={pe.restSeconds} step={15} min={15} max={600} label="Pause" format={formatRest} onChange={(v) => set({ restSeconds: v })} />
        </Tile>
        {!perSet && (<>
        <Tile label={time ? 'Sek. min' : 'Wdh. min'}>
          <MiniStepper value={pe.repMin} min={1} max={time ? 600 : 50} step={time ? 5 : 1} label={time ? 'Sekunden minimal' : 'Wiederholungen minimal'} onChange={(v) => set({ repMin: v, repMax: Math.max(v, pe.repMax) })} />
        </Tile>
        <Tile label={time ? 'Sek. max' : 'Wdh. max · dann ↑'}>
          <MiniStepper value={pe.repMax} min={1} max={time ? 600 : 50} step={time ? 5 : 1} label={time ? 'Sekunden maximal' : 'Wiederholungen maximal'} onChange={(v) => set({ repMax: v, repMin: Math.min(v, pe.repMin) })} />
        </Tile>
        </>)}
        {!time && !perSet && (
          <Tile label={isBodyweight ? `Zusatz / Unterst. (${unit})` : `Gewicht (${unit})`}>
            {pe.startWeight == null ? (
              <button
                className="h-8 w-full rounded-lg bg-border text-sm font-semibold"
                onClick={() =>
                  isBodyweight
                    ? // Ohne Gewichtsschritt gäbe es keine Steigerung der Zusatzlast/Unterstützung
                      set({ startWeight: 0, weightStep: pe.weightStep || 2.5 })
                    : set({ startWeight: defaultWeight(), startWeightSetAt: Date.now() })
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
                label="Gewicht"
                decimal
                stack={stack}
                onChange={(v) => set({ startWeight: displayToKg(v, unit), startWeightSetAt: Date.now() })}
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

      <Section title="Sätze einzeln einstellen">
        {!perSet ? (
          <>
            <p className="mb-2 text-xs text-muted">Jeder Satz bekommt eigene Wdh.-Ziele{time ? '' : ' und ein eigenes Gewicht'} – z. B. Satz 1: 8–12 mit 30 kg, Satz 2: 8–12 mit 20 kg.</p>
            <button
              onClick={() => saveSets(Array.from({ length: pe.sets }, () => ({ repMin: pe.repMin, repMax: pe.repMax })))}
              className="h-11 w-full rounded-xl bg-surface-2 text-sm font-semibold"
            >
              Pro Satz anpassen
            </button>
          </>
        ) : (
          <div className="space-y-2">
            {plans!.map((p, i) => (
              <div key={i} className="space-y-1.5 rounded-[14px] bg-surface-2 px-2.5 py-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold tracking-wider text-muted uppercase">Satz {i + 1}</span>
                  {plans!.length > 1 && (
                    <button onClick={() => removePlanSet(i)} className="flex size-8 items-center justify-center rounded-lg text-muted" aria-label={`Satz ${i + 1} entfernen`}>
                      <Trash2 className="size-4" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <span className="text-[10px] font-bold tracking-wider text-muted uppercase">{time ? 'Sek. min' : 'Wdh. min'}</span>
                    <MiniStepper value={p.repMin} min={1} max={time ? 600 : 50} step={time ? 5 : 1} label={`Satz ${i + 1} Wdh. minimal`} onChange={(v) => changeSet(i, { repMin: v, repMax: Math.max(v, p.repMax) })} />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold tracking-wider text-muted uppercase">{time ? 'Sek. max' : 'Wdh. max'}</span>
                    <MiniStepper value={p.repMax} min={1} max={time ? 600 : 50} step={time ? 5 : 1} label={`Satz ${i + 1} Wdh. maximal`} onChange={(v) => changeSet(i, { repMax: v, repMin: Math.min(v, p.repMin) })} />
                  </div>
                </div>
                {!time && (
                  <div>
                    <span className="text-[10px] font-bold tracking-wider text-muted uppercase">{isBodyweight ? `Zusatz / Unterst. (${unit})` : `Gewicht (${unit})`}</span>
                    {p.weight == null ? (
                      <button
                        className="h-8 w-full rounded-lg bg-border text-sm font-semibold"
                        onClick={() => changeSet(i, { weight: pe.startWeight ?? (isBodyweight ? 0 : defaultWeight()) })}
                      >
                        Automatisch – festlegen
                      </button>
                    ) : (
                      <div className="flex items-center gap-2">
                        <div className="flex-1">
                          <MiniStepper
                            value={kgToDisplay(p.weight, unit)}
                            step={weightStepDisplay}
                            min={kgToDisplay(minWeight(kind), unit)}
                            max={1000}
                            label={`Satz ${i + 1} Gewicht`}
                            decimal
                            stack={stack}
                            onChange={(v) => changeSet(i, { weight: displayToKg(v, unit) })}
                          />
                        </div>
                        <button className="h-8 rounded-lg px-2 text-xs font-semibold text-muted" onClick={() => changeSet(i, { weight: undefined })}>
                          Auto
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
            {!time && plans!.every((p) => p.weight != null) && <p className="text-xs text-warn">Alle Gewichte sind fest – die App schlägt keine Steigerung vor. „Auto“ schaltet sie wieder ein.</p>}
            {plans!.length < 10 && (
              <button onClick={addPlanSet} className="flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-sm font-semibold text-muted">
                <Plus className="size-4" /> Satz hinzufügen
              </button>
            )}
            <button onClick={() => set({ setPlans: undefined })} className="h-10 w-full rounded-xl text-sm font-semibold text-muted">
              Wieder alle Sätze gleich
            </button>
          </div>
        )}
      </Section>

      {!time && !isBodyweight && (
        <Section title="Gerät (Gewichtsstufen)">
          <select
            value={pe.machineId ?? ''}
            onChange={async (e) => {
              await updatePlanExercise(pe.id, { machineId: e.target.value || undefined })
              // Jedes Gerät hat sein eigenes Gewicht
              await syncPlanStartWeights([pe.exerciseId])
            }}
            aria-label="Gerät"
            className="h-11 w-full rounded-xl bg-surface-2 px-3 text-base outline-none"
          >
            <option value="">Kein Gerät – freier Gewichtsschritt</option>
            {data.machines.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
                {m.weights.length > 1 ? ` (${m.weights.length} Stufen)` : ' (Stufen fehlen)'}
              </option>
            ))}
          </select>
          <p className="mt-1.5 text-xs text-muted">
            {pe.machineId && (data.machines.find((m) => m.id === pe.machineId)?.weights.length ?? 0) > 1
              ? 'Vorschläge springen auf die nächste Stufe des Geräts.'
              : 'Geräte und ihre Stufen pflegst du im Gerätekatalog (Pläne → Gerätekatalog).'}
          </p>
        </Section>
      )}

      {!time && (
        <Section title={isBodyweight ? 'Schritt für Zusatz / Unterstützung' : 'Gewichtsschritt für Steigerungen'}>
          <div className="flex flex-wrap gap-2">
            {weightStepOptions(pe.weightStep, unit).map((s) => (
              <button
                key={s.label}
                onClick={() => set({ weightStep: s.kg })}
                aria-pressed={s.selected}
                className={`h-11 min-w-16 rounded-full px-3 text-sm font-medium ${s.selected ? 'bg-accent text-bg' : 'bg-surface-2 text-muted'}`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </Section>
      )}

      {!time && (
      <Section title="Gewichtserhöhung vorschlagen, wenn …">
        <p className="text-xs text-muted">
          … alle {pe.sets} Arbeitssätze das Wdh.-Maximum ({pe.repMax}) erreichen. Fehlt ein Satz oder musstest du das Gewicht in einem Satz senken, bleibt es beim
          gleichen Gewicht – so wird ein neues Gewicht erst eingearbeitet.
        </p>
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
          const removed = await removePlanExercise(pe.id)
          onClose()
          if (removed) toastUndo(`„${exercise?.name ?? 'Übung'}“ entfernt`, () => restorePlanExercise(removed))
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
  stack,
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
  /** Gerätestufen (Anzeige-Einheit): −/+ springen von Stufe zu Stufe */
  stack?: number[]
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100))
  const down = stackMove(stack, value, -1, step)
  const up = stackMove(stack, value, 1, step)
  const btn = 'tap-44 flex size-8 items-center justify-center rounded-[9px] bg-border text-lg active:bg-muted/40 disabled:opacity-30'
  return (
    <div className="flex items-center justify-between tabular-nums" role="group" aria-label={label}>
      <button type="button" className={btn} disabled={value <= min || down == null} aria-label={`${label} verringern`} onClick={() => down != null && onChange(clamp(down))}>
        −
      </button>
      {format ? (
        <span className="text-lg font-extrabold">{format(value)}</span>
      ) : (
        <NumberInput label={label} value={value} min={min} max={max} decimal={decimal} onChange={onChange} className="mx-1 h-8 text-lg font-extrabold" />
      )}
      <button type="button" className={btn} disabled={value >= max || up == null} aria-label={`${label} erhöhen`} onClick={() => up != null && onChange(clamp(up))}>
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

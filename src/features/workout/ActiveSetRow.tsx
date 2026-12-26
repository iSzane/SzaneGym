import { useEffect, useRef, useState } from 'react'
import { NumberInput } from '@/components/ui/NumberInput'
import { toast } from '@/components/ui/Toast'
import type { Settings, WorkoutSet } from '@/db/types'
import { openSetValues, saveSetDraft } from '@/db/workouts'
import { minWeight, type LoadKind } from '@/domain/load'
import { stepDown, stepUp } from '@/domain/machines'
import { displayToKg, kgToDisplay } from '@/lib/format'

/** Eingabe eines Satzes, wie sie das Häkchen übernimmt */
export interface SetValues {
  weight: number | undefined
  reps: number
  rir: number | undefined
}

/** Eingabefelder des geöffneten Satzes: Gewicht, Wdh. bzw. Sekunden und (wenn eingeschaltet) RIR */
export function ActiveSetRow({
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
  valuesRef: { current: SetValues }
}) {
  const initial = openSetValues(set)
  const [weight, setWeightState] = useState(initial.weight ?? 0)
  // Noch kein Gewicht bekannt (erstes Mal, kein Vorschlag): erst nach einer Eingabe gilt der Wert – auch eine bewusste 0
  const [weightSet, setWeightSet] = useState(initial.weight != null)
  // Jede Eingabe wird sofort beim Satz gemerkt – wechselt man zu einem anderen Satz, bleibt sie stehen
  const setWeight = (v: number) => {
    setWeightSet(true)
    setWeightState(v)
    void saveSetDraft(set.id, { weight: v })
  }
  const [reps, setRepsState] = useState(initial.reps ?? 8)
  const setReps = (v: number) => {
    setRepsState(v)
    void saveSetDraft(set.id, { reps: v })
  }
  const [rir, setRirState] = useState<number | undefined>(initial.rir)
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
  const btn = 'tap-44 flex size-10 shrink-0 items-center justify-center rounded-xl bg-border text-xl font-semibold active:bg-muted/40'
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
                  className="tap-44 mt-0.5 text-[10px] font-bold tracking-tight whitespace-nowrap text-muted"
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
              className={`h-11 flex-1 rounded-[10px] text-[13px] font-bold ${rir === v ? 'bg-text text-bg' : 'bg-surface text-muted'}`}
            >
              {v === 3 ? '3+' : v}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

import { effectiveWeights } from '@/domain/machines'
import { useLiveQuery } from 'dexie-react-hooks'
import { Sheet } from '@/components/ui/Sheet'
import { db } from '@/db/db'
import { updateMachine } from '@/db/machines'
import type { Settings } from '@/db/types'
import { formatNumber, kgToDisplay } from '@/lib/format'
import { SeatHeightField } from './SeatHeightField'

/** Gerät der Übung im Training: Sitzhöhe (änderbar), Notiz und die Gewichtsstufen mit dem aktuellen Gewicht */
export function MachineInfoSheet({
  open,
  onClose,
  machineId,
  currentWeight,
  unit,
}: {
  open: boolean
  onClose: () => void
  machineId: string
  currentWeight: number | undefined
  unit: Settings['unit']
}) {
  const machine = useLiveQuery(() => db.machines.get(machineId), [machineId])
  if (!open) return null
  if (!machine) {
    return (
      <Sheet open onClose={onClose} title="Gerät">
        <p className="text-sm text-muted">Das Gerät wurde gelöscht.</p>
      </Sheet>
    )
  }
  const stack = effectiveWeights(machine.weights, machine.addOns)
  const idx = currentWeight == null ? -1 : stack.findIndex((w) => Math.abs(w - currentWeight) < 0.01)
  const next = idx >= 0 ? stack[idx + 1] : undefined
  const fmt = (w: number) => formatNumber(Math.round(kgToDisplay(w, unit) * 100) / 100)
  return (
    <Sheet open onClose={onClose} title={machine.name}>
      <p className="-mt-1 mb-3 text-[12px] text-muted">{[machine.brand, machine.series].filter(Boolean).join(' · ') || 'Eigenes Gerät'}</p>
      <SeatHeightField key={machine.id} value={machine.seatHeight} onSave={(seatHeight) => void updateMachine(machine.id, { seatHeight })} />
      {machine.notes && <p className="mt-3 text-sm text-muted">{machine.notes}</p>}

      <h3 className="mt-4 mb-1.5 text-[10px] font-bold tracking-wider text-muted uppercase">Gewichtsstufen ({unit})</h3>
      {machine.weights.length === 0 ? (
        <p className="text-sm text-muted">Noch keine Stufen erfasst – im Gerätekatalog eintragen.</p>
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {stack.map((w, i) => (
              <span
                key={w}
                className={`rounded-lg px-2 py-1 text-[12px] tabular-nums ${i === idx ? 'bg-accent font-bold text-bg' : i === idx + 1 && idx >= 0 ? 'border border-dashed border-accent text-accent' : 'bg-surface-2 text-muted'}`}
              >
                {fmt(w)}
              </span>
            ))}
          </div>
          {idx >= 0 && (
            <p className="mt-2 text-[12px] text-muted">
              Stufe {idx + 1} von {stack.length}
              {next != null ? ` · nächste: ${fmt(next)} ${unit}` : ' · oberste Stufe'}
            </p>
          )}
        </>
      )}
    </Sheet>
  )
}

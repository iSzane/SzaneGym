import { useLiveQuery } from 'dexie-react-hooks'
import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { NumberInput } from '@/components/ui/NumberInput'
import { Sheet } from '@/components/ui/Sheet'
import { db } from '@/db/db'
import { deleteMachine, updateMachine } from '@/db/machines'
import { generateStack, parseWeights } from '@/domain/machines'
import { formatNumber } from '@/lib/format'

/** Gewichtsstufen eines Geräts erfassen: Start/Schritt/Maximum oder direkt als Liste */
export function MachineSheet({ machineId, onClose }: { machineId: string | null; onClose: () => void }) {
  const machine = useLiveQuery(() => (machineId ? db.machines.get(machineId) : undefined), [machineId])
  const [gen, setGen] = useState({ start: 10, step: 10, max: 100 })
  const [draft, setDraft] = useState<string | null>(null)
  if (!machine) return <Sheet open={false} onClose={onClose}>{null}</Sheet>

  const text = draft ?? machine.weights.map(formatNumber).join(', ')
  const save = (weights: number[]) => {
    setDraft(null)
    void updateMachine(machine.id, { weights })
  }
  const preview = generateStack(gen.start, gen.step, gen.max)

  return (
    <Sheet
      open
      onClose={() => {
        setDraft(null)
        onClose()
      }}
      title={machine.name}
    >
      <p className="mb-4 text-[12px] text-muted">{[machine.brand, machine.series].filter(Boolean).join(' · ') || 'Eigenes Gerät'}</p>

      <label className="mb-1 block text-sm font-medium text-muted">Name</label>
      <input
        key={machine.id}
        defaultValue={machine.name}
        onBlur={(e) => e.target.value.trim() && e.target.value !== machine.name && void updateMachine(machine.id, { name: e.target.value.trim() })}
        maxLength={80}
        className="mb-5 h-11 w-full rounded-xl bg-surface-2 px-3 text-base outline-none"
      />

      <h3 className="mb-2 text-sm font-medium text-muted">Gewichtsstufen (kg)</h3>
      <textarea
        value={text}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => draft !== null && save(parseWeights(draft))}
        rows={4}
        aria-label="Gewichtsstufen in kg"
        placeholder="z. B. 40, 50, 60, 70, 80"
        className="w-full rounded-xl bg-surface-2 p-3 text-base outline-none"
      />
      <p className="mt-1 text-[11px] text-muted">
        {machine.weights.length > 1 ? `${machine.weights.length} Stufen – Vorschläge springen auf die nächste Stufe.` : 'Mindestens 2 Stufen nötig, damit Vorschläge sie nutzen.'}
      </p>

      <h3 className="mt-5 mb-2 text-sm font-medium text-muted">Gleichmäßiger Stapel</h3>
      <div className="grid grid-cols-3 gap-2">
        {(
          [
            ['start', 'Start'],
            ['step', 'Schritt'],
            ['max', 'Maximum'],
          ] as const
        ).map(([k, label]) => (
          <div key={k} className="flex flex-col gap-1 rounded-[14px] bg-surface-2 px-2.5 py-2">
            <span className="text-[10px] font-bold tracking-wider text-muted uppercase">{label}</span>
            <NumberInput label={label} value={gen[k]} min={0.5} max={1000} decimal onChange={(v) => setGen({ ...gen, [k]: v })} className="h-8 text-lg font-extrabold" />
          </div>
        ))}
      </div>
      <button
        onClick={() => save(preview)}
        disabled={preview.length < 2}
        className="mt-2 h-11 w-full rounded-xl bg-accent text-sm font-semibold text-bg disabled:opacity-40"
      >
        {preview.length >= 2 ? `${preview.length} Stufen übernehmen (${formatNumber(preview[0]!)}–${formatNumber(preview[preview.length - 1]!)} kg)` : 'Werte prüfen'}
      </button>

      <h3 className="mt-5 mb-2 text-sm font-medium text-muted">Notiz</h3>
      <textarea
        key={`n${machine.id}`}
        defaultValue={machine.notes ?? ''}
        onBlur={(e) => e.target.value !== (machine.notes ?? '') && void updateMachine(machine.id, { notes: e.target.value })}
        rows={2}
        maxLength={300}
        placeholder="z. B. Zusatzgewicht 2,5 kg hinten"
        className="w-full rounded-xl bg-surface-2 p-3 text-base outline-none"
      />

      <button
        onClick={async () => {
          if (!window.confirm(`„${machine.name}“ löschen? Planübungen verlieren nur die Zuordnung.`)) return
          await deleteMachine(machine.id)
          onClose()
        }}
        className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl text-warn"
      >
        <Trash2 className="size-5" /> Gerät löschen
      </button>
    </Sheet>
  )
}

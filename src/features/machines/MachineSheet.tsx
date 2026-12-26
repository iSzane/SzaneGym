import { useLiveQuery } from 'dexie-react-hooks'
import { BadgeCheck, ChevronDown, Plus, Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { NumberInput } from '@/components/ui/NumberInput'
import { Sheet } from '@/components/ui/Sheet'
import { db } from '@/db/db'
import { deleteMachine, updateMachine } from '@/db/machines'
import { assignMachineAndSync } from '@/db/workouts'
import { effectiveWeights, generateStack, parseAddOns, parseWeights } from '@/domain/machines'
import { formatNumber } from '@/lib/format'

/** Gewichtsstufen eines Geräts erfassen: Start/Schritt/Maximum oder direkt als Liste */
export function MachineSheet({ machineId, onClose }: { machineId: string | null; onClose: () => void }) {
  const machine = useLiveQuery(() => (machineId ? db.machines.get(machineId) : undefined), [machineId])
  const [gen, setGen] = useState({ start: 10, step: 10, max: 100 })
  const [draft, setDraft] = useState<string | null>(null)
  const [addDraft, setAddDraft] = useState<string | null>(null)
  const [open, setOpen] = useState<'gen' | 'assign' | null>(null)
  const [pick, setPick] = useState<{ plan: string; day: string; pe: string }>({ plan: '', day: '', pe: '' })
  // Alle Planübungen mit Plan/Tag/Übung – für Zuweisung (Filter) und Liste
  const tree = useLiveQuery(async () => {
    const [plans, days, pes, exercises] = await Promise.all([db.plans.toArray(), db.planDays.toArray(), db.planExercises.toArray(), db.exercises.toArray()])
    return { plans: plans.filter((p) => !p.archivedAt).sort((a, b) => a.name.localeCompare(b.name, 'de')), days, pes, exercises: new Map(exercises.map((e) => [e.id, e])) }
  }, [])
  if (!machine) return <Sheet open={false} onClose={onClose}>{null}</Sheet>

  const text = draft ?? machine.weights.map(formatNumber).join(', ')
  const save = (weights: number[]) => {
    setDraft(null)
    void updateMachine(machine.id, { weights })
  }
  const planOf = new Map((tree?.plans ?? []).map((p) => [p.id, p]))
  const dayOf = new Map((tree?.days ?? []).map((d) => [d.id, d]))
  const label = (peId: string) => {
    const pe = tree?.pes.find((x) => x.id === peId)
    const day = pe && dayOf.get(pe.planDayId)
    return { pe, name: pe ? (tree?.exercises.get(pe.exerciseId)?.name ?? 'Übung') : '', day: day?.name ?? '', plan: (day && planOf.get(day.planId)?.name) ?? '' }
  }
  const assigned = (tree?.pes ?? []).filter((pe) => pe.machineId === machine.id).map((pe) => label(pe.id))
  const daysOfPlan = (tree?.days ?? []).filter((d) => d.planId === pick.plan).sort((a, b) => a.orderIndex - b.orderIndex)
  const pesOfDay = (tree?.pes ?? []).filter((pe) => pe.planDayId === pick.day).sort((a, b) => a.orderIndex - b.orderIndex)
  const target = pick.pe ? label(pick.pe) : undefined
  const otherMachine = target?.pe?.machineId && target.pe.machineId !== machine.id
  const selectCls = 'h-10 w-full min-w-0 rounded-xl bg-surface-2 px-2.5 text-[14px] outline-none disabled:opacity-40'
  const fieldCls = 'h-10 w-full min-w-0 rounded-xl bg-surface-2 px-2.5 text-[14px] outline-none'
  const preview = generateStack(gen.start, gen.step, gen.max)

  const range = machine.weights.length ? `${formatNumber(machine.weights[0]!)}–${formatNumber(machine.weights[machine.weights.length - 1]!)} kg` : ''
  const head = 'mb-1 text-[10px] font-bold tracking-wider text-muted uppercase'
  const toggle = (k: 'gen' | 'assign') => setOpen(open === k ? null : k)

  return (
    <Sheet
      open
      onClose={() => {
        setDraft(null)
        setOpen(null)
        onClose()
      }}
      title={machine.name}
    >
      <p className="-mt-1 mb-3 text-[12px] text-muted">
        {[machine.brand, machine.series].filter(Boolean).join(' · ') || 'Eigenes Gerät'}
        {machine.certified && <span className="ml-2 inline-flex items-center gap-0.5 font-semibold text-accent"><BadgeCheck className="size-3.5" />Zertifiziert</span>}
      </p>

      <div className="grid grid-cols-2 gap-2">
        <label className="col-span-2">
          <span className={head}>Name</span>
          <input
            key={machine.id}
            defaultValue={machine.name}
            onBlur={(e) => e.target.value.trim() && e.target.value !== machine.name && void updateMachine(machine.id, { name: e.target.value.trim() })}
            maxLength={80}
            className={fieldCls}
          />
        </label>
        <label>
          <span className={head}>Sitzhöhe</span>
          <input
            key={`s${machine.id}`}
            defaultValue={machine.seatHeight ?? ''}
            onBlur={(e) => e.target.value.trim() !== (machine.seatHeight ?? '') && void updateMachine(machine.id, { seatHeight: e.target.value.trim() })}
            maxLength={60}
            placeholder="z. B. 4"
            className={fieldCls}
          />
        </label>
        <label className="col-span-2">
          <span className={head}>Eigengewicht Gerät (kg, optional)</span>
          <input
            key={`b${machine.id}`}
            defaultValue={machine.baseWeight ? formatNumber(machine.baseWeight) : ''}
            onBlur={(e) => {
              const v = Number(e.target.value.replace(',', '.'))
              const next = e.target.value.trim() && Number.isFinite(v) && v > 0 ? Math.min(500, v) : undefined
              if (next !== machine.baseWeight) void updateMachine(machine.id, { baseWeight: next })
            }}
            inputMode="decimal"
            placeholder="z. B. 20 für die Stange oder den Schlitten"
            aria-label="Eigengewicht des Geräts in kg"
            className={fieldCls}
          />
          <span className="mt-1 block text-[11px] text-muted">Nur zur Info. Im Training zählt allein das Gewicht, das du auflegst oder steckst.</span>
        </label>
        <label>
          <span className={head}>Notiz</span>
          <input
            key={`n${machine.id}`}
            defaultValue={machine.notes ?? ''}
            onBlur={(e) => e.target.value !== (machine.notes ?? '') && void updateMachine(machine.id, { notes: e.target.value })}
            maxLength={300}
            placeholder="z. B. Lehne 2"
            className={fieldCls}
          />
        </label>
      </div>

      <section className="mt-4">
        <div className="mb-1 flex items-baseline justify-between">
          <h3 className={head.replace('mb-1 ', '')}>Gewichtsstufen (kg)</h3>
          <span className={`text-[11px] ${machine.weights.length > 1 ? 'text-muted' : 'text-warn'}`}>
            {machine.weights.length > 1 ? `${machine.weights.length} Stufen · ${range}` : 'mind. 2 Stufen nötig'}
          </span>
        </div>
        <textarea
          value={text}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => draft !== null && save(parseWeights(draft))}
          rows={2}
          aria-label="Gewichtsstufen in kg"
          placeholder="z. B. 40, 50, 60, 70, 80"
          className="w-full rounded-xl bg-surface-2 px-2.5 py-2 text-[14px] outline-none"
        />
        <label className="mt-2 block">
          <span className="mb-1 block text-[10px] font-bold tracking-wider text-muted uppercase">Zusatzgewichte (kg, optional)</span>
          <input
            value={addDraft ?? (machine.addOns ?? []).map(formatNumber).join(', ')}
            onChange={(e) => setAddDraft(e.target.value)}
            onBlur={() => {
              if (addDraft === null) return
              void updateMachine(machine.id, { addOns: parseAddOns(addDraft) })
              setAddDraft(null)
            }}
            placeholder="z. B. 2,5, 2,5 für zwei Stifte"
            aria-label="Zusatzgewichte in kg"
            className={fieldCls}
          />
          {(machine.addOns?.length ?? 0) > 0 && machine.weights.length > 1 && (
            <span className="mt-1 block text-[11px] text-muted">Damit {effectiveWeights(machine.weights, machine.addOns).length} einstellbare Gewichte – die Empfehlungen nutzen auch die Zwischenstufen.</span>
          )}
        </label>
        <button onClick={() => toggle('gen')} aria-expanded={open === 'gen'} className="mt-1 flex h-8 items-center gap-1 text-[12px] font-semibold text-accent">
          Gleichmäßigen Stapel erzeugen <ChevronDown className={`size-4 transition-transform ${open === 'gen' ? 'rotate-180' : ''}`} />
        </button>
        {open === 'gen' && (
          <div className="mt-1 flex items-end gap-2">
            {(
              [
                ['start', 'Start'],
                ['step', 'Schritt'],
                ['max', 'Max.'],
              ] as const
            ).map(([k, title]) => (
              <div key={k} className="flex min-w-0 flex-1 flex-col rounded-xl bg-surface-2 px-2 py-1">
                <span className="text-[9px] font-bold tracking-wider text-muted uppercase">{title}</span>
                <NumberInput label={title} value={gen[k]} min={0.5} max={1000} decimal onChange={(v) => setGen({ ...gen, [k]: v })} className="h-7 text-base font-extrabold" />
              </div>
            ))}
            <button
              onClick={() => {
                save(preview)
                setOpen(null)
              }}
              disabled={preview.length < 2}
              className="h-12 shrink-0 rounded-xl bg-accent px-3 text-[13px] font-semibold text-bg disabled:opacity-40"
            >
              {preview.length >= 2 ? `${preview.length} übernehmen` : 'Prüfen'}
            </button>
          </div>
        )}
      </section>

      <section className="mt-4">
        <div className="mb-1 flex items-baseline justify-between">
          <h3 className={head.replace('mb-1 ', '')}>Zugewiesene Übungen</h3>
          <span className="text-[11px] text-muted">{assigned.length}</span>
        </div>
        {assigned.length > 0 && (
          <ul className="divide-y divide-border/60 rounded-xl bg-surface-2 px-2.5">
            {assigned.map((a) => (
              <li key={a.pe!.id} className="flex items-center gap-2 py-1.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{a.name}</span>
                  <span className="block truncate text-[11px] text-muted">
                    {a.plan} · {a.day}
                  </span>
                </span>
                <button onClick={() => void assignMachineAndSync(a.pe!.id, undefined)} aria-label={`${a.name} lösen`} className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted active:bg-border">
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <button onClick={() => toggle('assign')} aria-expanded={open === 'assign'} className="mt-1 flex h-8 items-center gap-1 text-[12px] font-semibold text-accent">
          <Plus className="size-4" /> Übung zuweisen
        </button>
        {open === 'assign' && (
          <div className="mt-1 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <select aria-label="Plan" value={pick.plan} onChange={(e) => setPick({ plan: e.target.value, day: '', pe: '' })} className={selectCls}>
                <option value="">Plan …</option>
                {(tree?.plans ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <select aria-label="Trainingstag" value={pick.day} disabled={!pick.plan} onChange={(e) => setPick({ ...pick, day: e.target.value, pe: '' })} className={selectCls}>
                <option value="">Tag …</option>
                {daysOfPlan.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-2">
              <select aria-label="Übung" value={pick.pe} disabled={!pick.day} onChange={(e) => setPick({ ...pick, pe: e.target.value })} className={selectCls}>
                <option value="">Übung …</option>
                {pesOfDay.map((pe) => (
                  <option key={pe.id} value={pe.id}>
                    {tree?.exercises.get(pe.exerciseId)?.name ?? 'Übung'}
                    {pe.machineId === machine.id ? ' ✓' : pe.machineId ? ' (anderes Gerät)' : ''}
                  </option>
                ))}
              </select>
              <button
                disabled={!pick.pe || target?.pe?.machineId === machine.id}
                onClick={async () => {
                  await assignMachineAndSync(pick.pe, machine.id)
                  setPick({ ...pick, pe: '' })
                }}
                className="h-10 shrink-0 rounded-xl bg-accent px-4 text-[13px] font-semibold text-bg disabled:opacity-40"
              >
                {otherMachine ? 'Ersetzen' : 'Zuweisen'}
              </button>
            </div>
          </div>
        )}
      </section>

      <button
        onClick={async () => {
          if (!window.confirm(`„${machine.name}“ löschen? Planübungen verlieren nur die Zuordnung.`)) return
          await deleteMachine(machine.id)
          onClose()
        }}
        className="mt-4 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold text-warn"
      >
        <Trash2 className="size-4" /> Aus „Meine Geräte“ entfernen
      </button>
    </Sheet>
  )
}

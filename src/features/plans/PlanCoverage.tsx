import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db } from '@/db/db'
import { muscleMapStatus } from '@/db/stats'
import { MUSCLES, type Muscle } from '@/db/types'
import { formatNumber } from '@/lib/format'
import { MUSCLE_LABELS } from '@/lib/labels'
import { BodyFigures, Legend, NEUTRAL_FILL, STATUS } from '../progress/MuscleMap'

/** Einfärbung eines einzelnen Trainingstags: je mehr Sätze, desto kräftiger */
const DAY_SHADES = ['#2f7a4d', '#3fae6a', '#4ade80']
const dayShade = (sets: number) => (sets <= 0 ? NEUTRAL_FILL : DAY_SHADES[sets < 3 ? 0 : sets < 5 ? 1 : 2]!)

/**
 * Welche Muskeln deckt der Plan ab? „Ganzer Plan“: Sätze pro Woche (jeder Tag einmal), eingefärbt wie die Muskel-Map.
 * Ein einzelner Trainingstag: Sätze pro Einheit. Hauptmuskel zählt voll, Hilfsmuskel halb.
 */
export function PlanCoverage({ planId }: { planId: string }) {
  const [dayId, setDayId] = useState<string | null>(null)
  const [selected, setSelected] = useState<Muscle | null>(null)

  const data = useLiveQuery(async () => {
    const days = (await db.planDays.where('planId').equals(planId).toArray()).sort((a, b) => a.orderIndex - b.orderIndex)
    const pes = days.length ? await db.planExercises.where('planDayId').anyOf(days.map((d) => d.id)).toArray() : []
    const exercises = new Map((await db.exercises.toArray()).map((e) => [e.id, e]))
    return { days, pes, exercises }
  }, [planId])

  if (!data || data.pes.length === 0) return null
  const { days, pes, exercises } = data
  const day = days.find((d) => d.id === dayId) ?? null

  const sets = new Map<Muscle, number>(MUSCLES.map((m) => [m, 0]))
  for (const pe of pes) {
    if (day && pe.planDayId !== day.id) continue
    const e = exercises.get(pe.exerciseId)
    if (!e) continue
    sets.set(e.primaryMuscle, (sets.get(e.primaryMuscle) ?? 0) + pe.sets)
    for (const m of e.secondaryMuscles) sets.set(m, (sets.get(m) ?? 0) + pe.sets * 0.5)
  }
  const valueOf = (m: Muscle) => sets.get(m) ?? 0
  const colorOf = (m: Muscle) => (day ? dayShade(valueOf(m)) : STATUS[muscleMapStatus(valueOf(m))].fill)
  const hit = MUSCLES.filter((m) => valueOf(m) > 0).sort((a, b) => valueOf(b) - valueOf(a) || MUSCLE_LABELS[a].localeCompare(MUSCLE_LABELS[b], 'de'))
  const missing = MUSCLES.filter((m) => valueOf(m) <= 0)
  const setsText = (m: Muscle) => `${formatNumber(valueOf(m))} ${valueOf(m) === 1 ? 'Satz' : 'Sätze'}`
  // Übungen im gewählten Umfang (Plan oder Tag), die den ausgewählten Muskel treffen
  const hitting = selected
    ? pes
        .filter((pe) => !day || pe.planDayId === day.id)
        .flatMap((pe) => {
          const e = exercises.get(pe.exerciseId)
          if (!e) return []
          const primary = e.primaryMuscle === selected
          if (!primary && !e.secondaryMuscles.includes(selected)) return []
          return [{ id: pe.id, name: e.name, sets: pe.sets, primary, dayName: days.find((d) => d.id === pe.planDayId)?.name ?? '' }]
        })
        .sort((a, b) => Number(b.primary) - Number(a.primary) || b.sets - a.sets || a.name.localeCompare(b.name, 'de'))
    : []
  const toggle = (m: Muscle) => setSelected(selected === m ? null : m)

  const chip = (id: string | null, label: string) => (
    <button
      key={id ?? 'all'}
      aria-pressed={dayId === id}
      onClick={() => {
        setDayId(id)
        setSelected(null)
      }}
      className={`h-8 shrink-0 rounded-full px-3 text-[12px] font-bold whitespace-nowrap ${dayId === id ? 'bg-text text-bg' : 'bg-surface-2 text-muted'}`}
    >
      {label}
    </button>
  )

  return (
    <section aria-label="Muskelabdeckung" className="space-y-2.5 rounded-[20px] bg-surface p-3.5">
      <div>
        <h2 className="text-[17px] font-extrabold">Muskelabdeckung</h2>
        <p className="text-[11px] text-muted">{day ? `Sätze pro Einheit · ${day.name}` : 'Sätze pro Woche · jeder Trainingstag einmal'}</p>
      </div>

      {days.length > 1 && (
        <div role="group" aria-label="Trainingstag" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-0.5">
          {chip(null, 'Ganzer Plan')}
          {days.map((d) => chip(d.id, d.name))}
        </div>
      )}

      <BodyFigures colorOf={colorOf} selected={selected} onSelect={toggle} />

      <div aria-live="polite" className="flex min-h-11 items-center gap-2.5 rounded-xl bg-surface-2 px-3 py-2">
        <span aria-hidden className="size-3 shrink-0 rounded" style={{ background: selected ? colorOf(selected) : '#2a2f38' }} />
        <span className="min-w-0 flex-1 text-[13px] font-bold">{selected ? MUSCLE_LABELS[selected] : 'Muskel antippen'}</span>
        <span className="text-right text-xs text-muted">
          {selected ? (
            <>
              <span className="font-bold" style={{ color: day ? dayShade(valueOf(selected)) : STATUS[muscleMapStatus(valueOf(selected))].text }}>
                {setsText(selected)}
              </span>
              {!day && ` · ${STATUS[muscleMapStatus(valueOf(selected))].hint}`}
            </>
          ) : (
            'im Körper oder in der Liste'
          )}
        </span>
      </div>

      {selected && (
        <div className="rounded-xl bg-surface-2 px-3 py-2">
          <div className="mb-1 text-[10px] font-bold tracking-wider text-muted">ÜBUNGEN FÜR {MUSCLE_LABELS[selected].toUpperCase()}</div>
          {hitting.length === 0 ? (
            <p className="py-1 text-[13px] text-muted">Keine Übung trifft diesen Muskel{day ? ' an diesem Tag' : ' im Plan'}.</p>
          ) : (
            <ul>
              {hitting.map((h) => (
                <li key={h.id} className="flex items-baseline gap-2 border-t border-border/60 py-1.5 first:border-t-0">
                  <span className="min-w-0 flex-1 text-[13px] font-semibold">
                    {h.name}
                    {!day && <span className="ml-1.5 text-[11px] font-normal text-muted">{h.dayName}</span>}
                  </span>
                  <span className="shrink-0 text-[11px] text-muted">{h.primary ? 'Hauptmuskel' : 'Hilfsmuskel'}</span>
                  <span className="w-14 shrink-0 text-right text-[12px] font-bold">
                    {formatNumber(h.primary ? h.sets : h.sets * 0.5)} {h.primary ? (h.sets === 1 ? 'Satz' : 'Sätze') : 'Sätze'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {day ? (
        <ul aria-label="Legende" className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-[#c3c8d1]">
          <Legend color={DAY_SHADES[2]!}>5+ Sätze</Legend>
          <Legend color={DAY_SHADES[1]!}>3–4 Sätze</Legend>
          <Legend color={DAY_SHADES[0]!}>1–2 Sätze</Legend>
          <Legend color={NEUTRAL_FILL} ring>
            Nicht trainiert
          </Legend>
        </ul>
      ) : (
        <ul aria-label="Legende" className="grid grid-cols-2 gap-x-2.5 gap-y-1.5 text-[11px] text-[#c3c8d1]">
          <Legend color={STATUS.ok.fill}>Im Ziel 6–12 Sätze</Legend>
          <Legend color={STATUS.low.fill}>Zu wenig 1–3 Sätze</Legend>
          <Legend color={STATUS.under.fill}>Knapp 3–6 Sätze</Legend>
          <Legend color={STATUS.high.fill}>Zu viel &gt;12 Sätze</Legend>
          <Legend color={STATUS.none.fill} ring>
            Nicht abgedeckt
          </Legend>
        </ul>
      )}

      <div className="flex flex-wrap gap-1.5">
        {hit.map((m) => (
          <button
            key={m}
            aria-pressed={selected === m}
            onClick={() => toggle(m)}
            className={`min-h-8 rounded-full px-2.5 text-xs font-bold text-bg ${selected === m ? 'shadow-[0_0_0_2px_var(--color-text)]' : ''}`}
            style={{ background: colorOf(m) }}
          >
            {MUSCLE_LABELS[m]} · {formatNumber(valueOf(m))}
          </button>
        ))}
      </div>

      {missing.length > 0 && (
        <p className="text-[12px] text-muted">
          <span className="font-semibold">{day ? 'Nicht trainiert:' : 'Nicht abgedeckt:'}</span> {missing.map((m) => MUSCLE_LABELS[m]).join(', ')}
        </p>
      )}
    </section>
  )
}

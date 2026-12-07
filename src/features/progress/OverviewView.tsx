import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/db'
import { dayLabel, type WorkoutSummary } from '@/db/stats'
import { LABEL_COLORS } from '@/lib/labelColors'
import { MonthView } from './MonthView'

const MONTHS = 6

/** Kalender des Monats, Einheiten pro Monat (nach Trainingstag gestapelt) und Monatsliste */
export function OverviewView({ summaries, back }: { summaries: WorkoutSummary[]; back: string }) {
  const days = useLiveQuery(async () => new Map((await db.planDays.toArray()).map((d) => [d.id, d])), [])

  // Letzte Monate (ältester zuerst)
  const now = new Date()
  const months = Array.from({ length: MONTHS }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (MONTHS - 1 - i), 1)
    return { year: d.getFullYear(), month: d.getMonth(), label: d.toLocaleDateString('de-DE', { month: 'short' }).replace('.', '') }
  })
  const keyOf = (s: WorkoutSummary) => s.workout.planDayId ?? `name:${s.workout.name}`
  const info = new Map<string, { label: string; color: string }>()
  for (const s of summaries) {
    const k = keyOf(s)
    if (info.has(k)) continue
    const day = s.workout.planDayId ? days?.get(s.workout.planDayId) : undefined
    info.set(k, { label: dayLabel({ name: s.workout.name, shortLabel: day?.shortLabel }), color: day?.labelColor ?? '' })
  }
  // Tage ohne eigene Farbe bekommen eine noch freie aus der Palette, damit die Balken unterscheidbar bleiben
  const taken = new Set([...info.values()].map((i) => i.color).filter(Boolean))
  const free = LABEL_COLORS.map(([, hex]) => hex).filter((hex) => !taken.has(hex))
  let next = 0
  for (const i of info.values()) if (!i.color) i.color = free[next++ % Math.max(free.length, 1)] ?? LABEL_COLORS[0]![1]
  const perMonth = months.map((m) => {
    const items = summaries.filter((s) => {
      const d = new Date(s.workout.startedAt)
      return d.getFullYear() === m.year && d.getMonth() === m.month
    })
    const byKey = new Map<string, number>()
    for (const s of items) byKey.set(keyOf(s), (byKey.get(keyOf(s)) ?? 0) + 1)
    return { ...m, count: items.length, sets: items.reduce((a, s) => a + s.setCount, 0), byKey }
  })
  const max = Math.max(1, ...perMonth.map((m) => m.count))
  const keys = [...info.keys()]

  const W = 330
  const H = 130
  const bw = 34
  const step = (W - 10) / MONTHS
  const chartH = 92

  return (
    <div className="space-y-3 tabular-nums">
      <MonthView summaries={summaries} back={back} />

      <section className="space-y-2 rounded-[20px] bg-surface p-3.5">
        <div className="text-xs font-bold text-muted">EINHEITEN PRO MONAT</div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Einheiten pro Monat: ${perMonth.map((m) => `${m.label} ${m.count}`).join(', ')}`}>
          {perMonth.map((m, i) => {
            const x = 5 + i * step + (step - bw) / 2
            let y = chartH
            return (
              <g key={`${m.year}-${m.month}`}>
                {keys.map((k) => {
                  const n = m.byKey.get(k) ?? 0
                  if (!n) return null
                  const h = (n / max) * (chartH - 14)
                  y -= h
                  return <rect key={k} x={x} y={y} width={bw} height={Math.max(h - 1, 1)} rx="3" fill={info.get(k)!.color} />
                })}
                {m.count > 0 && (
                  <text x={x + bw / 2} y={y - 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#8b93a1">
                    {m.count}
                  </text>
                )}
                <text x={x + bw / 2} y={H - 14} textAnchor="middle" fontSize="11" fill="#8b93a1">
                  {m.label}
                </text>
              </g>
            )
          })}
        </svg>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted">
          {keys.map((k) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className="size-2.5 rounded-[3px]" style={{ backgroundColor: info.get(k)!.color }} />
              {info.get(k)!.label}
            </span>
          ))}
        </div>
      </section>

      <section className="rounded-[20px] bg-surface px-3.5 py-1">
        {[...perMonth].reverse().map((m) => (
          <div key={`${m.year}-${m.month}`} className="flex items-center justify-between border-b border-surface-2 py-2.5 text-sm last:border-0">
            <span className="font-semibold">{new Date(m.year, m.month, 1).toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}</span>
            <span className="text-xs text-muted">
              {m.count} {m.count === 1 ? 'Einheit' : 'Einheiten'} · {m.sets} Sätze
            </span>
          </div>
        ))}
      </section>
    </div>
  )
}

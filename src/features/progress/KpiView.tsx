import { ArrowDown, ArrowUp, ClipboardCheck, Clock, Flame, Minus, Trophy, Weight } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { overallStats, type WorkoutSummary } from '@/db/stats'
import { formatNumber, kgToDisplay } from '@/lib/format'
import { formatDelta, formatDuration } from '@/features/workout/formatStats'
import { VolumeView } from './VolumeView'

const RANGES: [days: number | null, label: string][] = [
  [7, '7 Tage'],
  [30, '30 Tage'],
  [90, '90 Tage'],
  [null, 'Alle'],
]

/** Kennzahlen für einen Zeitraum, Einheiten pro Woche und Wochenvolumen pro Muskel */
export function KpiView({ summaries, unit }: { summaries: WorkoutSummary[]; unit: 'kg' | 'lbs' }) {
  const [days, setDays] = useState<number | null>(30)
  const since = days == null ? 0 : Date.now() - days * 86_400_000
  const inRange = summaries.filter((s) => s.workout.startedAt >= since)
  const all = overallStats(summaries)

  const deltas = inRange.map((s) => s.delta).filter((d): d is number => d != null)
  const delta = deltas.length ? deltas.reduce((a, b) => a + b, 0) / deltas.length : null
  const records = inRange.reduce((a, s) => a + s.records, 0)
  const volume = inRange.reduce((a, s) => a + s.volume, 0)
  const avgMs = inRange.length ? inRange.reduce((a, s) => a + s.durationMs, 0) / inRange.length : 0
  // kg → Tonnen, lbs → Tausend lbs („k“)
  const thousands = kgToDisplay(volume, unit) / 1000
  const volumeText = `${formatNumber(thousands >= 10 ? Math.round(thousands) : Math.round(thousands * 10) / 10)} ${unit === 'kg' ? 't' : 'k lbs'}`
  const maxWeek = Math.max(1, ...all.weeks.map((w) => w.count))
  const tone = delta == null ? '' : delta >= 0 ? 'text-success' : 'text-danger'

  return (
    <div className="space-y-3 tabular-nums">
      <div className="flex gap-1.5" role="group" aria-label="Zeitraum">
        {RANGES.map(([d, label]) => (
          <button
            key={label}
            aria-pressed={days === d}
            onClick={() => setDays(d)}
            className={`h-8 rounded-full px-3 text-[12px] font-bold whitespace-nowrap ${days === d ? 'bg-text text-bg' : 'bg-surface text-muted'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Tile icon={<ClipboardCheck />} value={String(inRange.length)} label="Einheiten" />
        <Tile
          icon={delta == null ? <Minus /> : delta >= 0 ? <ArrowUp strokeWidth={2.75} /> : <ArrowDown strokeWidth={2.75} />}
          value={delta == null ? '–' : formatDelta(delta)}
          label="Leistung ggü. davor"
          tone={tone}
        />
        <Tile icon={<Flame />} value={String(all.weekStreak)} label={all.weekStreak === 1 ? 'Woche in Folge' : 'Wochen in Folge'} />
        <Tile icon={<Trophy />} value={String(records)} label="Rekorde" />
        <Tile icon={<Weight />} value={volumeText} label="Bewegt gesamt" />
        <Tile icon={<Clock />} value={inRange.length ? formatDuration(avgMs) : '–'} label="Ø Dauer" />
      </div>

      <section className="space-y-2 rounded-[20px] bg-surface p-3.5">
        <div className="flex justify-between text-xs">
          <span className="font-bold">Einheiten pro Woche</span>
          <span className="text-muted">letzte {all.weeks.length} Wochen</span>
        </div>
        <div className="flex h-24 items-end gap-1" role="img" aria-label={`Einheiten pro Woche: ${all.weeks.map((w) => w.count).join(', ')}`}>
          {all.weeks.map((w, i) => {
            const current = i === all.weeks.length - 1
            return (
              <div key={w.start} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                {w.count > 0 && <span className="text-[10px] font-bold text-muted">{w.count}</span>}
                <span className={`w-full rounded-t-[4px] ${w.count === 0 ? 'bg-surface-2' : current ? 'bg-accent' : 'bg-accent/45'}`} style={{ height: w.count === 0 ? 3 : `${(w.count / maxWeek) * 70}%` }} />
              </div>
            )
          })}
        </div>
        <div className="flex justify-between text-[10px] text-muted">
          <span>{new Date(all.weeks[0]!.start).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}</span>
          <span>diese Woche</span>
        </div>
      </section>

      <VolumeView />
    </div>
  )
}

function Tile({ icon, value, label, tone = '' }: { icon: ReactNode; value: ReactNode; label: string; tone?: string }) {
  return (
    <div className="rounded-[14px] bg-surface p-3">
      <div className={`flex items-center gap-2 text-[20px] leading-tight font-extrabold ${tone}`}>
        <span className={`flex shrink-0 [&>svg]:size-[18px] ${tone || 'text-accent'}`}>{icon}</span>
        <span className="truncate">{value}</span>
      </div>
      <div className="mt-0.5 text-[11px] leading-tight text-muted">{label}</div>
    </div>
  )
}

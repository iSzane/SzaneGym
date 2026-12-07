import { useLiveQuery } from 'dexie-react-hooks'
import { Flame } from 'lucide-react'
import type { ReactNode } from 'react'
import { exerciseOverviews, overallStats, type WorkoutSummary } from '@/db/stats'
import { formatNumber, kgToDisplay } from '@/lib/format'
import { formatDuration } from '@/features/workout/formatStats'

/** Gesamtzahlen, Einheiten pro Woche und meisttrainierte Übungen */
export function StatsView({ summaries, unit }: { summaries: WorkoutSummary[]; unit: 'kg' | 'lbs' }) {
  const o = overallStats(summaries)
  const top = useLiveQuery(async () => (await exerciseOverviews()).sort((a, b) => b.sessions - a.sessions).slice(0, 5), [summaries.length])
  const maxWeek = Math.max(1, ...o.weeks.map((w) => w.count))
  // kg → Tonnen, lbs → Tausend lbs („k“)
  const thousands = kgToDisplay(o.volume, unit) / 1000
  const volumeText = `${formatNumber(thousands >= 10 ? Math.round(thousands) : Math.round(thousands * 10) / 10)} ${unit === 'kg' ? 't' : 'k lbs'}`

  return (
    <div className="space-y-3 tabular-nums">
      <div className="grid grid-cols-3 gap-2">
        <Tile value={String(o.workouts)} label="Einheiten gesamt" />
        <Tile value={formatNumber(o.perWeek)} label="Ø pro Woche · 8 W." />
        <Tile
          value={
            <span className="flex items-center gap-1">
              {o.weekStreak}
              {o.weekStreak >= 2 && <Flame className="size-4 text-accent" />}
            </span>
          }
          label={o.weekStreak === 1 ? 'Woche in Folge' : 'Wochen in Folge'}
        />
        <Tile value={formatDuration(o.avgMs)} label="Ø Dauer" />
        <Tile value={volumeText} label="bewegt gesamt" />
        <Tile value={String(o.records)} label="Rekorde gesamt" />
      </div>

      <section className="space-y-2 rounded-[20px] bg-surface p-3.5">
        <div className="flex justify-between text-xs">
          <span className="font-bold">Einheiten pro Woche</span>
          <span className="text-muted">letzte {o.weeks.length} Wochen</span>
        </div>
        <div className="flex h-24 items-end gap-1" role="img" aria-label={`Einheiten pro Woche: ${o.weeks.map((w) => w.count).join(', ')}`}>
          {o.weeks.map((w, i) => {
            const current = i === o.weeks.length - 1
            return (
              <div key={w.start} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                {w.count > 0 && <span className="text-[10px] font-bold text-muted">{w.count}</span>}
                <span
                  className={`w-full rounded-t-[4px] ${w.count === 0 ? 'bg-surface-2' : current ? 'bg-accent' : 'bg-accent/45'}`}
                  style={{ height: w.count === 0 ? 3 : `${(w.count / maxWeek) * 70}%` }}
                />
              </div>
            )
          })}
        </div>
        <div className="flex justify-between text-[10px] text-muted">
          <span>{new Date(o.weeks[0]!.start).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}</span>
          <span>diese Woche</span>
        </div>
      </section>

      {top && top.length > 0 && (
        <section className="space-y-1.5 rounded-[20px] bg-surface p-3.5">
          <div className="text-xs font-bold">Meisttrainierte Übungen</div>
          <ol className="space-y-1">
            {top.map((t, i) => (
              <li key={t.exerciseId} className="flex items-center gap-2.5 text-sm">
                <span className="w-4 text-xs font-bold text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
                <span className="shrink-0 text-xs text-muted">{t.sessions}×</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="px-1 pt-1 text-xs font-bold text-muted">WOCHENVOLUMEN PRO MUSKEL</div>
    </div>
  )
}

function Tile({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="rounded-[14px] bg-surface p-3">
      <div className="truncate text-[20px] leading-tight font-extrabold">{value}</div>
      <div className="mt-0.5 text-[11px] leading-tight text-muted">{label}</div>
    </div>
  )
}

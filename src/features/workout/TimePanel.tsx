import { Dumbbell } from 'lucide-react'
import type { Settings } from '@/db/types'
import { estimateWorkoutEnd } from '@/domain/workoutEta'
import { formatClock } from '@/lib/date'
import { formatNumber, kgToDisplay } from '@/lib/format'
import { useNow } from './restTimer'
import type { Row } from './workoutRow'

function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return [Math.floor(s / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, '0')).join(':')
}

/** Start, laufende Trainingszeit und bewegtes Gewicht. Nur dieser Kasten zeichnet sich jede Sekunde neu. */
export function TimePanel({ startedAt, rows, volume, unit }: { startedAt: number; rows: Row[]; volume: number; unit: Settings['unit'] }) {
  const now = useNow(1000)
  const estimatedEnd = estimateWorkoutEnd(startedAt, rows.map((r) => ({ restSeconds: r.we.restSeconds, skipped: r.we.skipped, sets: r.sets })), now)
  return (
    <section aria-label="Zeit" className="grid grid-cols-3 divide-x divide-border rounded-2xl bg-surface py-3 text-center">
      <div>
        <div className="text-[10px] font-bold tracking-wider text-muted">START</div>
        <div className="mt-0.5 text-lg font-bold">{formatClock(startedAt)} Uhr</div>
        {estimatedEnd && (
          <div className="text-[11px] font-semibold text-muted" title="Geschätzt aus den offenen Sätzen und deinem Tempo">
            Ende ca. {formatClock(estimatedEnd)}
          </div>
        )}
      </div>
      <div>
        <div className="text-[10px] font-bold tracking-wider text-muted">TRAININGSZEIT</div>
        <div className="mt-0.5 text-lg font-bold">{formatElapsed(now - startedAt)}</div>
      </div>
      <div>
        <div className="text-[10px] font-bold tracking-wider text-muted">BEWEGT</div>
        <div className="mt-0.5 flex items-center justify-center gap-1 text-lg font-bold">
          <Dumbbell className="size-4 text-success" aria-hidden="true" />
          {formatNumber(Math.round(kgToDisplay(volume, unit)))} {unit}
        </div>
      </div>
    </section>
  )
}

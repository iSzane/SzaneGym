import { SkipForward, Timer } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { formatRest } from '@/lib/format'
import { useNow, useRestTimer } from './restTimer'

/** Pausentimer am unteren Rand */
export function RestBar() {
  const { endsAt, total, add, stop } = useRestTimer()
  const now = useNow(250)
  const fired = useRef<number | null>(null)
  const remaining = endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0

  useEffect(() => {
    if (endsAt && remaining === 0 && fired.current !== endsAt) {
      fired.current = endsAt
      stop()
    }
  }, [endsAt, remaining, stop])

  if (!endsAt) return null
  const pct = total > 0 ? Math.min(100, (remaining / total) * 100) : 0
  const btn = 'h-11 rounded-[10px] bg-border px-2.5 text-[13px] font-bold active:bg-muted/40'
  return (
    <div className="pb-safe fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg px-3 pb-3">
      <div className="flex items-center gap-2.5 rounded-[18px] bg-surface-2 px-3 py-2.5 shadow-[0_-8px_24px_rgba(0,0,0,0.35)]">
        <div
          className="flex size-12 shrink-0 items-center justify-center rounded-full"
          style={{
            background: `conic-gradient(var(--color-accent) 0 ${pct}%, var(--color-border) ${pct}% 100%)`,
          }}
        >
          <span className="flex size-[38px] items-center justify-center rounded-full bg-surface-2">
            <Timer className="size-[18px] text-accent" />
          </span>
        </div>
        <div className="flex-1">
          <div className="text-[11px] font-bold tracking-wider text-muted">PAUSE</div>
          <div className="text-[26px] leading-none font-extrabold tabular-nums">{formatRest(remaining)}</div>
        </div>
        <button className={btn} onClick={() => add(-15)}>
          −15
        </button>
        <button className={btn} onClick={() => add(15)}>
          +15
        </button>
        <button className={`${btn} flex w-11 items-center justify-center px-0`} onClick={stop} aria-label="Pause überspringen">
          <SkipForward className="size-[18px]" />
        </button>
      </div>
    </div>
  )
}

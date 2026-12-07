import { ArrowDown, ArrowUp, Trophy } from 'lucide-react'

/** Pfeil ggü. letztem Mal: grün hoch = besser, rot runter = schlechter, nichts = gleich (Platzhalter hält die Spalte) */
export function Trend({ now, before, className = 'size-4' }: { now: number; before: number | undefined; className?: string }) {
  if (before == null || before <= 0 || Math.abs(now - before) < 0.005) return <span className={className} />
  return now > before ? (
    <ArrowUp className={`${className} text-success`} strokeWidth={2.75} aria-label="besser als letztes Mal" />
  ) : (
    <ArrowDown className={`${className} text-danger`} strokeWidth={2.75} aria-label="schlechter als letztes Mal" />
  )
}

/** Persönlicher Rekord: Pokal + „PR“ */
export function PrBadge() {
  return (
    <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-accent/15 px-1 py-0.5 text-[10px] leading-none font-extrabold text-accent" aria-label="Persönlicher Rekord" title="Persönlicher Rekord">
      <Trophy className="size-3" strokeWidth={2.5} />
      PR
    </span>
  )
}

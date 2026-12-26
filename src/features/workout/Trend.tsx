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

/** Persönlicher Rekord: nur der Pokal, spart Platz neben dem Ergebnis */
export function PrBadge() {
  return (
    <span className="inline-flex shrink-0 text-accent" role="img" aria-label="Persönlicher Rekord" title="Persönlicher Rekord">
      <Trophy className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
    </span>
  )
}

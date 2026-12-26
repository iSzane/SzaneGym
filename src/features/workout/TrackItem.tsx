import { Check, SkipForward } from 'lucide-react'
import type { ReactNode } from 'react'

export type TrackStatus = 'done' | 'partial' | 'skipped' | 'current' | 'open'
const TRACK_LABEL: Record<TrackStatus, string> = { done: 'erledigt', partial: 'erledigt, Sätze übersprungen', skipped: 'übersprungen', current: 'als Nächstes', open: 'offen' }

/** Strang links neben den Übungen: Knoten mit Status, Linie bis zur nächsten Übung (grün/orange = schon geschafft) */
export function TrackItem({ status, last, label, children }: { status: TrackStatus; last: boolean; label: string; children: ReactNode }) {
  const node =
    status === 'done'
      ? 'bg-accent text-bg'
      : status === 'partial'
        ? 'bg-warn text-bg'
        : status === 'skipped'
          ? 'border border-border bg-bg text-muted'
          : status === 'current'
            ? 'border-2 border-accent bg-bg'
            : 'border-2 border-border bg-bg'
  const line = status === 'done' ? 'bg-accent' : status === 'partial' ? 'bg-warn' : 'bg-border'
  return (
    <div className="relative pl-7">
      {/* Linie: von der Mitte dieses Knotens bis zur Mitte des nächsten (Abstand zwischen den Karten: 8 px) */}
      {!last && <span aria-hidden="true" className={`absolute top-[23px] -bottom-[31px] left-[9px] w-0.5 ${line}`} />}
      <span
        role="img"
        aria-label={`${label}: ${TRACK_LABEL[status]}`}
        className={`absolute top-[13px] left-0 z-[1] flex size-5 items-center justify-center rounded-full ${node}`}
      >
        {(status === 'done' || status === 'partial') && <Check className="size-3" strokeWidth={3.5} />}
        {status === 'skipped' && <SkipForward className="size-2.5" />}
        {status === 'current' && <span className="size-2 rounded-full bg-accent" />}
      </span>
      {children}
    </div>
  )
}

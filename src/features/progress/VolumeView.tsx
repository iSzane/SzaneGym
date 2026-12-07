import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { VOLUME_MAX, VOLUME_MIN, startOfWeek, volumeStatus, weeklyVolume } from '@/db/stats'
import { formatNumber } from '@/lib/format'
import { MUSCLE_LABELS } from '@/lib/labels'

const BAR_MAX = 16 // Skalenende des Balkens (Sätze)

/** Wochenvolumen pro Muskel (harte Sätze), blätterbar */
export function VolumeView() {
  const [offset, setOffset] = useState(0) // Wochen zurück
  // Kalenderwochen per setDate – feste 7 × 24 h verrutschen bei der Zeitumstellung
  const ref = new Date()
  ref.setDate(ref.getDate() - offset * 7)
  const weekStart = startOfWeek(ref)
  const data = useLiveQuery(() => weeklyVolume(weekStart), [weekStart])
  const current = offset === 0

  const end = new Date(weekStart)
  end.setDate(end.getDate() + 6)
  const range = `${new Date(weekStart).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })} – ${end.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })}`
  const title = current ? 'Diese Woche' : offset === 1 ? 'Letzte Woche' : range
  const trained = data?.filter((v) => v.sets > 0) ?? []
  const untrained = data?.filter((v) => v.sets === 0) ?? []

  const color = (sets: number) => {
    const st = volumeStatus(sets)
    return st === 'ok' ? 'bg-accent' : st === 'high' ? 'bg-red-400' : current ? 'bg-suggest' : 'bg-warn'
  }
  const textColor = (sets: number) => {
    const st = volumeStatus(sets)
    return st === 'ok' ? 'text-success' : st === 'high' ? 'text-red-400' : current ? 'text-suggest' : 'text-warn'
  }

  return (
    <section className="space-y-3 rounded-[20px] bg-surface p-3.5">
      <div className="px-0.5 text-xs font-bold text-muted">WOCHENVOLUMEN PRO MUSKEL</div>
      <div className="flex items-center justify-between">
        <button onClick={() => setOffset(offset + 1)} className="flex size-10 items-center justify-center rounded-xl bg-surface-2 text-accent" aria-label="Vorherige Woche">
          <ChevronLeft className="size-5" />
        </button>
        <div className="text-center">
          <div className="font-bold">{title}</div>
          {(current || offset === 1) && <div className="text-[11px] text-muted">{range}</div>}
        </div>
        <button
          onClick={() => setOffset(Math.max(0, offset - 1))}
          disabled={current}
          className="flex size-10 items-center justify-center rounded-xl bg-surface-2 text-accent disabled:opacity-30"
          aria-label="Nächste Woche"
        >
          <ChevronRight className="size-5" />
        </button>
      </div>

      {data && trained.length === 0 && <p className="py-4 text-center text-sm text-muted">In dieser Woche noch kein Training.</p>}

      <ul className="space-y-2.5">
        {trained.map((v) => (
          <li key={v.muscle}>
            <div className="mb-1 flex items-baseline justify-between text-sm">
              <span className="font-semibold">{MUSCLE_LABELS[v.muscle]}</span>
              <span className={`font-extrabold tabular-nums ${textColor(v.sets)}`}>{formatNumber(v.sets)}</span>
            </div>
            <div className="relative h-2 rounded-full bg-surface-2">
              <span className="absolute inset-y-0 bg-white/8" style={{ left: `${(VOLUME_MIN / BAR_MAX) * 100}%`, width: `${((VOLUME_MAX - VOLUME_MIN) / BAR_MAX) * 100}%` }} />
              <span className={`absolute inset-y-0 left-0 rounded-full ${color(v.sets)}`} style={{ width: `${Math.min(100, (v.sets / BAR_MAX) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>

      {untrained.length > 0 && trained.length > 0 && <p className="text-xs text-muted">Nicht trainiert: {untrained.map((v) => MUSCLE_LABELS[v.muscle]).join(', ')}</p>}

      <p className="border-t border-surface-2 pt-2.5 text-[11px] leading-relaxed text-muted">
        Ziel: {VOLUME_MIN}–{VOLUME_MAX} harte Sätze pro Muskel und Woche (grün). Darunter {current ? 'ist die Woche noch nicht vorbei' : 'zu wenig für optimalen Muskelaufbau'}, darüber wird die Erholung knapp. Der Hauptmuskel zählt jeden Arbeitssatz voll, weitere
        beteiligte Muskeln halb.
      </p>
    </section>
  )
}

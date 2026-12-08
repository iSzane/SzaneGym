import { useLiveQuery } from 'dexie-react-hooks'
import { HeartPulse, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { db } from '@/db/db'
import { useSettings } from '@/db/settings'
import type { CardioSession } from '@/db/types'
import {
  CARDIO_INTENSITY_LABELS,
  CARDIO_TYPE_LABELS,
  lastWeekStarts,
  targetProgress,
  WEEKLY_TARGET_MINUTES,
  weekStartOf,
  weekTotals,
} from '@/domain/cardio'
import { formatNumber } from '@/lib/format'
import { CardioSheet } from './CardioSheet'

const INTENSITY_COLOR = { easy: 'bg-accent', moderate: 'bg-suggest', hard: 'bg-warn' } as const

const dayText = (ms: number) => new Date(ms).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' })

/** Ausdauertraining: Einheiten erfassen und das Wochenziel (WHO: 150 Min. mäßig, harte Minuten zählen doppelt) verfolgen */
export function CardioPage() {
  const settings = useSettings()
  const sessions = useLiveQuery(() => db.cardioSessions.orderBy('date').reverse().toArray(), [])
  const [editing, setEditing] = useState<CardioSession | 'new' | null>(null)
  const now = Date.now()

  if (settings && !settings.showCardio) {
    return (
      <>
        <PageHeader title="Ausdauer" />
        <div className="space-y-3 px-4 pb-6">
          <p className="rounded-2xl bg-surface p-4 text-sm text-muted">
            Das Ausdauertraining ist ausgeschaltet. Du kannst es unter Einstellungen → Training aktivieren.
          </p>
          <Link to="/settings" className="flex h-12 items-center justify-center rounded-xl bg-surface-2 text-sm font-semibold text-accent">
            Zu den Einstellungen
          </Link>
        </div>
      </>
    )
  }

  const all = sessions ?? []
  const week = weekTotals(all, weekStartOf(now))
  const progress = targetProgress(week)
  const weeks = lastWeekStarts(now, 6).map((start) => ({ start, w: weekTotals(all, start) }))
  const maxEq = Math.max(WEEKLY_TARGET_MINUTES, ...weeks.map((x) => x.w.equivalent))
  const remaining = Math.max(0, WEEKLY_TARGET_MINUTES - week.equivalent)

  return (
    <>
      <PageHeader
        title="Ausdauer"
        action={
          <button onClick={() => setEditing('new')} className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-bg" aria-label="Einheit erfassen">
            <Plus className="size-[22px]" strokeWidth={2.6} />
          </button>
        }
      />
      <div className="space-y-3 px-4 pb-6">
        <section aria-label="Wochenziel" className="rounded-[20px] bg-surface p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[11px] font-bold tracking-wider text-muted">DIESE WOCHE</h2>
            <span className="text-[11px] text-muted">Ziel {WEEKLY_TARGET_MINUTES} Min.</span>
          </div>
          <div className="mt-1 flex items-baseline gap-1.5 tabular-nums">
            <span className="text-[34px] leading-none font-extrabold">{formatNumber(week.equivalent)}</span>
            <span className="text-sm text-muted">von {WEEKLY_TARGET_MINUTES} Min.</span>
          </div>
          <div className="mt-3 flex h-3 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Wochenziel">
            <div className={`h-full ${progress >= 1 ? 'bg-accent' : 'bg-suggest'}`} style={{ width: `${progress * 100}%` }} />
          </div>
          <p className="mt-2 text-[12px] text-muted">
            {progress >= 1
              ? 'Wochenziel erreicht.'
              : `Noch ${formatNumber(remaining)} Min. bis zum Ziel.`}
            {week.count > 0 && ` · ${week.count} ${week.count === 1 ? 'Einheit' : 'Einheiten'}, ${formatNumber(week.total)} Min. insgesamt`}
          </p>
          {week.hard > 0 && <p className="text-[12px] text-muted">Harte Minuten zählen doppelt ({formatNumber(week.hard)} Min. hart).</p>}
        </section>

        <section aria-label="Letzte Wochen" className="rounded-[20px] bg-surface p-4">
          <h2 className="mb-2 text-[11px] font-bold tracking-wider text-muted">LETZTE 6 WOCHEN</h2>
          <div className="relative flex h-24 items-end gap-2">
            <div className="absolute inset-x-0 border-t border-dashed border-border" style={{ bottom: `${(WEEKLY_TARGET_MINUTES / maxEq) * 100}%` }} aria-hidden />
            {weeks.map(({ start, w }, i) => (
              <div key={start} className="flex h-full flex-1 flex-col items-center justify-end gap-1">
                <div className="flex w-full flex-col-reverse overflow-hidden rounded-md bg-surface-2" style={{ height: `${Math.max(2, (w.equivalent / maxEq) * 100)}%` }} aria-label={`Woche ab ${dayText(start)}: ${w.equivalent} Minuten`}>
                  {(['easy', 'moderate', 'hard'] as const).map((k) =>
                    w[k] > 0 ? <div key={k} className={INTENSITY_COLOR[k]} style={{ flexGrow: k === 'hard' ? w[k] * 2 : w[k] }} /> : null,
                  )}
                </div>
                <span className={`text-[10px] ${i === weeks.length - 1 ? 'font-bold text-text' : 'text-muted'}`}>{new Date(start).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })}</span>
              </div>
            ))}
          </div>
          <ul aria-label="Legende" className="mt-2 flex gap-x-4 text-[11px] text-[#c3c8d1]">
            {(['easy', 'moderate', 'hard'] as const).map((k) => (
              <li key={k} className="flex items-center gap-1.5">
                <span className={`size-2.5 rounded-sm ${INTENSITY_COLOR[k]}`} /> {CARDIO_INTENSITY_LABELS[k].label}
              </li>
            ))}
          </ul>
        </section>

        <section aria-label="Einheiten" className="space-y-1.5">
          <h2 className="text-[11px] font-bold tracking-wider text-muted">EINHEITEN</h2>
          {sessions && all.length === 0 && (
            <div className="rounded-2xl bg-surface p-5 text-center">
              <HeartPulse className="mx-auto mb-2 size-7 text-muted" />
              <p className="text-sm font-semibold">Noch keine Einheit</p>
              <p className="mt-1 text-[12px] text-muted">Erfasse deine erste Einheit mit dem Plus oben rechts.</p>
            </div>
          )}
          {all.slice(0, 30).map((s) => (
            <button key={s.id} onClick={() => setEditing(s)} className="flex w-full items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 text-left active:bg-surface-2">
              <span className={`h-9 w-1.5 shrink-0 rounded-full ${INTENSITY_COLOR[s.intensity]}`} aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold">
                  {CARDIO_TYPE_LABELS[s.type]} · {s.minutes} Min.
                </span>
                <span className="block truncate text-[11px] text-muted">
                  {dayText(s.date)} · {CARDIO_INTENSITY_LABELS[s.intensity].label}
                  {s.avgHr ? ` · Ø ${s.avgHr} bpm` : ''}
                  {s.distanceKm ? ` · ${formatNumber(s.distanceKm)} km` : ''}
                  {s.rpe ? ` · RPE ${s.rpe}` : ''}
                </span>
              </span>
            </button>
          ))}
        </section>

        <p className="px-1 text-[11px] text-muted">
          Orientierung: WHO empfiehlt 150–300 Min. mäßige Ausdauer pro Woche, intensive Minuten zählen doppelt. Das ist keine medizinische Beratung – bei Beschwerden oder Vorerkrankungen sprich vor hartem Training mit einer Ärztin oder einem Arzt.
        </p>
      </div>
      <CardioSheet value={editing} onClose={() => setEditing(null)} />
    </>
  )
}

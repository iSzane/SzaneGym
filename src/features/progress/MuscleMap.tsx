import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronDown } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { muscleMapStatus, muscleSources, rollingMuscleVolume, VOLUME_MAX, VOLUME_MIN, type MuscleMapStatus } from '@/db/stats'
import type { Muscle } from '@/db/types'
import { formatNumber } from '@/lib/format'
import { MUSCLE_LABELS } from '@/lib/labels'
import { MuscleRecommendations } from './MuscleRecommendations'
import { BACK_HALF, FRONT_HALF, type BodyPath } from './muscleMapPaths'

/** Farben je Status: fill = Fläche/Balken, text = gut lesbar auf dunklem Grund */
export const STATUS: Record<MuscleMapStatus, { fill: string; text: string; hint: string }> = {
  none: { fill: '#3a404b', text: '#8b93a1', hint: 'Nicht trainiert' },
  low: { fill: '#dc2626', text: '#f87171', hint: 'Zu wenig für Muskelaufbau' },
  under: { fill: '#fb923c', text: '#fb923c', hint: 'Knapp unter dem Zielbereich' },
  ok: { fill: '#4ade80', text: '#4ade80', hint: 'Im Zielbereich' },
  high: { fill: '#a78bfa', text: '#a78bfa', hint: 'Sehr viel – Erholung im Blick behalten' },
}
export const NEUTRAL_FILL = '#3a404b'
const NEUTRAL = '#232830'
const OUTLINE = '#0b0d10'
const BAR_MAX = 16 // Sätze am rechten Balkenende

/**
 * Muskel-Map: Körper vorne/hinten, jeder Muskel eingefärbt nach harten Sätzen pro Woche
 * (Hauptmuskel voll, Hilfsmuskel halb). Zeitraum: letzte 7 Tage oder Ø der letzten 4 Wochen.
 */
export function MuscleMap() {
  const [days, setDays] = useState<7 | 28>(28)
  const [selected, setSelected] = useState<Muscle | null>(null)
  const [attentionOpen, setAttentionOpen] = useState(false)
  const [goodOpen, setGoodOpen] = useState(false)
  const data = useLiveQuery(() => rollingMuscleVolume(days), [days])
  // Herkunft der Sätze des angetippten Muskels (welche Übungen, an welchen Trainingstagen)
  const sources = useLiveQuery(async () => (selected ? muscleSources(selected, days) : []), [selected, days])

  const sets = new Map<Muscle, number>(data?.map((v) => [v.muscle, v.sets]) ?? [])
  const valueOf = (m: Muscle) => sets.get(m) ?? 0
  const statusOf = (m: Muscle) => STATUS[muscleMapStatus(valueOf(m))]
  const sorted = [...sets.keys()].sort((a, b) => valueOf(a) - valueOf(b) || MUSCLE_LABELS[a].localeCompare(MUSCLE_LABELS[b], 'de'))
  const attention = sorted.filter((m) => valueOf(m) < VOLUME_MIN)
  const good = sorted.filter((m) => valueOf(m) >= VOLUME_MIN).reverse()
  const toggle = (m: Muscle) => setSelected(selected === m ? null : m)
  const setsText = (m: Muscle) => `${formatNumber(valueOf(m))} ${valueOf(m) === 1 ? 'Satz' : 'Sätze'}`

  return (
    <>
      <section aria-label="Muskel-Map" className="space-y-2.5 rounded-[20px] bg-surface p-3.5">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-extrabold">Muskel-Map</h2>
          </div>
          <div role="group" aria-label="Zeitraum" className="flex rounded-[10px] bg-surface-2 p-[3px]">
            {(
              [
                [7, '7 Tage'],
                [28, 'Ø 4 Wochen'],
              ] as const
            ).map(([d, label]) => (
              <button
                key={d}
                aria-pressed={days === d}
                onClick={() => setDays(d)}
                className={`min-h-8 rounded-lg px-2.5 text-xs ${days === d ? 'bg-text font-bold text-bg' : 'font-semibold text-muted'}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <BodyFigures colorOf={(m) => statusOf(m).fill} selected={selected} onSelect={toggle} />

        <div aria-live="polite" className="flex min-h-11 items-center gap-2.5 rounded-xl bg-surface-2 px-3 py-2">
          <span aria-hidden className="size-3 shrink-0 rounded" style={{ background: selected ? statusOf(selected).fill : '#2a2f38' }} />
          <span className="min-w-0 flex-1 text-[13px] font-bold">{selected ? MUSCLE_LABELS[selected] : 'Muskel antippen'}</span>
          <span className="text-right text-xs text-muted">
            {selected ? (
              <>
                <span className="font-bold" style={{ color: statusOf(selected).text }}>
                  {setsText(selected)}
                </span>{' '}
                · {statusOf(selected).hint}
              </>
            ) : (
              'im Körper oder in den Listen'
            )}
          </span>
        </div>

        {selected && sources && (
          <div className="rounded-xl bg-surface-2 px-3 py-2" aria-label={`Übungen für ${MUSCLE_LABELS[selected]}`}>
            <div className="mb-1 flex text-[10px] font-bold tracking-wider text-muted">
              <span className="flex-1">ÜBUNGEN FÜR {MUSCLE_LABELS[selected].toUpperCase()}</span>
              <span>{days === 7 ? 'SÄTZE' : 'Ø / WOCHE'}</span>
            </div>
            {sources.length === 0 ? (
              <p className="py-1 text-[13px] text-muted">In diesem Zeitraum hat keine Übung diesen Muskel trainiert.</p>
            ) : (
              <ul>
                {sources.map((src) => (
                  <li key={src.exerciseId} className="flex items-baseline gap-2 border-t border-border/60 py-1.5 first:border-t-0">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-semibold">{src.name}</span>
                      <span className="block text-[11px] text-muted">
                        {src.workouts.map((w) => (w.count > 1 ? `${w.name} ×${w.count}` : w.name)).join(' · ')}
                        {days !== 7 && ` · ${src.sets} ${src.sets === 1 ? 'Satz' : 'Sätze'} in 4 Wo.`}
                      </span>
                    </span>
                    <span className="shrink-0 text-[11px] text-muted">{src.primary ? 'Hauptmuskel' : 'Hilfsmuskel (½)'}</span>
                    <span className="w-10 shrink-0 text-right text-[12px] font-bold">{formatNumber(src.value)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <ul aria-label="Legende" className="grid grid-cols-2 gap-x-2.5 gap-y-1.5 text-[11px] text-[#c3c8d1]">
          <Legend color={STATUS.ok.fill}>Im Ziel 6–12 Sätze</Legend>
          <Legend color={STATUS.low.fill}>Zu wenig 1–3 Sätze</Legend>
          <Legend color={STATUS.under.fill}>Knapp 3–6 Sätze</Legend>
          <Legend color={STATUS.high.fill}>Zu viel &gt;12 Sätze</Legend>
          <Legend color={STATUS.none.fill} ring>
            Nicht trainiert
          </Legend>
        </ul>
        <p className="text-[11px] text-muted">
          {days === 7
            ? 'Letzte 7 Tage · Hauptmuskel zählt voll, Hilfsmuskel halb.'
            : 'Durchschnitt der letzten 4 Wochen – glättet Ausreißer wie eine ausgefallene Einheit.'}
        </p>
      </section>

      <Collapsible title="Braucht Aufmerksamkeit" count={attention.length} open={attentionOpen} onToggle={() => setAttentionOpen(!attentionOpen)}>
        {attention.length === 0 ? (
          <p className="text-sm text-muted">Alle Muskeln liegen im Zielbereich. Stark!</p>
        ) : (
          <div className="space-y-2">
            {attention.map((m) => {
              const st = statusOf(m)
              const isSel = selected === m
              return (
                <button
                  key={m}
                  aria-pressed={isSel}
                  onClick={() => toggle(m)}
                  className={`block w-full rounded-[14px] px-3 py-2.5 text-left ${isSel ? 'bg-border shadow-[inset_0_0_0_1.5px_var(--color-text)]' : 'bg-surface-2'}`}
                >
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-semibold">{MUSCLE_LABELS[m]}</span>
                    <span className="text-[13px] font-extrabold" style={{ color: st.text }}>
                      {setsText(m)}
                    </span>
                  </span>
                  <span className="relative mt-1.5 block h-1.5 rounded-full bg-bg/60">
                    <span className="absolute inset-y-0 bg-white/8" style={{ left: `${(VOLUME_MIN / BAR_MAX) * 100}%`, width: `${((VOLUME_MAX - VOLUME_MIN) / BAR_MAX) * 100}%` }} />
                    <span className="absolute inset-y-0 left-0 rounded-full" style={{ background: st.fill, width: `${Math.max(3, Math.min(100, (valueOf(m) / BAR_MAX) * 100))}%` }} />
                  </span>
                  <span className="mt-1 block text-[11px] text-muted">{st.hint}</span>
                </button>
              )
            })}
          </div>
        )}
      </Collapsible>

      <Collapsible title="Gut abgedeckt" count={good.length} open={goodOpen} onToggle={() => setGoodOpen(!goodOpen)}>
        {good.length === 0 ? (
          <p className="text-sm text-muted">Noch kein Muskel im Zielbereich.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {good.map((m) => (
              <button
                key={m}
                aria-pressed={selected === m}
                onClick={() => toggle(m)}
                className={`min-h-9 rounded-full px-3 text-xs font-bold text-bg ${selected === m ? 'shadow-[0_0_0_2px_var(--color-text)]' : ''}`}
                style={{ background: statusOf(m).fill }}
              >
                {MUSCLE_LABELS[m]} · {setsText(m)}
              </button>
            ))}
          </div>
        )}
      </Collapsible>

      <MuscleRecommendations />
    </>
  )
}

export function Collapsible({ title, count, open, onToggle, children }: { title: string; count: number; open: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <section aria-label={title} className="rounded-[20px] bg-surface px-3.5 py-2">
      <h2>
        <button onClick={onToggle} aria-expanded={open} className="flex min-h-11 w-full items-center gap-2 text-left">
          <span className="flex-1 text-[15px] font-extrabold">{title}</span>
          <span className="flex h-[22px] min-w-[22px] items-center justify-center rounded-full bg-border px-1.5 text-xs font-bold text-[#c3c8d1]">{count}</span>
          <ChevronDown className={`size-5 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      {open && <div className="pt-1 pb-1.5">{children}</div>}
    </section>
  )
}

export function Legend({ color, ring, children }: { color: string; ring?: boolean; children: ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <span aria-hidden className="size-3 rounded" style={{ background: color, boxShadow: ring ? 'inset 0 0 0 1px #5b6270' : undefined }} />
      {children}
    </li>
  )
}

/** Körper vorne/hinten; jeder Muskel in der Farbe, die colorOf liefert (antippbar, wenn onSelect gesetzt ist) */
export function BodyFigures({ colorOf, selected, onSelect }: { colorOf: (m: Muscle) => string; selected?: Muscle | null; onSelect?: (m: Muscle) => void }) {
  const figure = (half: BodyPath[], label: string, aria: string) => {
    const paths = half.map((p, i) => {
      const isSel = !!p.muscle && p.muscle === selected
      return (
        <path
          key={i}
          d={p.d}
          fill={p.muscle ? colorOf(p.muscle) : NEUTRAL}
          fillOpacity={p.faint ? 0.78 : undefined}
          stroke={isSel ? '#f2f4f7' : OUTLINE}
          strokeWidth={isSel ? 2.4 : 1.2}
          strokeLinejoin="round"
          onClick={p.muscle && onSelect ? () => onSelect(p.muscle!) : undefined}
          className={p.muscle && onSelect ? 'cursor-pointer' : undefined}
        />
      )
    })
    return (
      <figure className="flex flex-col items-center gap-1.5">
        <svg viewBox="0 0 200 432" className="h-auto w-full max-w-[168px]" role="img" aria-label={aria}>
          <ellipse cx="100" cy="424" rx="54" ry="6" fill="#15181d" />
          <ellipse cx="100" cy="27" rx="15" ry="19" fill={NEUTRAL} stroke={OUTLINE} strokeWidth="1.2" />
          <g>{paths}</g>
          <g transform="translate(200 0) scale(-1 1)">{paths}</g>
        </svg>
        <figcaption className="text-[11px] font-bold tracking-wider text-muted">{label}</figcaption>
      </figure>
    )
  }
  return (
    <div className="grid grid-cols-2 rounded-2xl bg-[#101317] px-1 pt-2.5 pb-2">
      {figure(FRONT_HALF, 'VORNE', 'Körper von vorne, Muskeln eingefärbt')}
      {figure(BACK_HALF, 'HINTEN', 'Körper von hinten, Muskeln eingefärbt')}
    </div>
  )
}

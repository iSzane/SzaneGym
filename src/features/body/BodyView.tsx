import { useLiveQuery } from 'dexie-react-hooks'
import { Dumbbell, Percent, Plus, Ruler, Scale, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/ui/EmptyState'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { bmi, bodyEntries, dayStart, deleteBodyEntry, saveBodyEntry } from '@/db/body'
import { useSettings } from '@/db/settings'
import type { BodyEntry } from '@/db/types'
import { displayToKg, formatNumber, kgToDisplay } from '@/lib/format'

type Metric = 'weight' | 'bodyFat' | 'waist' | 'muscleMass'

/** Körperdaten: Gewicht, Körperfett, Bauchumfang, Muskelmasse – Kachel antippen zeigt den Verlauf */
export function BodyView() {
  const settings = useSettings()
  const unit = settings?.unit ?? 'kg'
  const entries = useLiveQuery(() => bodyEntries(), [])
  const [editing, setEditing] = useState<{ date: number } | null>(null)
  const [metric, setMetric] = useState<Metric>('weight')

  if (!entries) return null
  const mass = (kg: number) => `${formatNumber(Math.round(kgToDisplay(kg, unit) * 10) / 10)} ${unit}`
  const METRICS: { key: Metric; label: string; icon: ReactNode; fmt: (v: number) => string; toDisplay: (v: number) => number }[] = [
    { key: 'weight', label: 'Gewicht', icon: <Scale />, fmt: mass, toDisplay: (v) => kgToDisplay(v, unit) },
    { key: 'bodyFat', label: 'Körperfett', icon: <Percent />, fmt: (v) => `${formatNumber(v)} %`, toDisplay: (v) => v },
    { key: 'waist', label: 'Bauchumfang', icon: <Ruler />, fmt: (v) => `${formatNumber(v)} cm`, toDisplay: (v) => v },
    { key: 'muscleMass', label: 'Muskelmasse', icon: <Dumbbell />, fmt: mass, toDisplay: (v) => kgToDisplay(v, unit) },
  ]
  const m = METRICS.find((x) => x.key === metric)!
  const latest = (k: Metric) => entries.find((e) => e[k] != null)
  const series = entries.filter((e) => e[metric] != null).slice(0, 60).reverse()
  const latestWeight = latest('weight')
  const openNew = () => setEditing({ date: dayStart() })

  // Veränderung ggü. dem Eintrag, der mindestens 30 Tage älter ist
  const lastEntry = series[series.length - 1]
  const limit = lastEntry ? new Date(lastEntry.date) : null
  limit?.setDate(limit.getDate() - 30)
  const ref = limit ? [...series].reverse().find((e) => e.date <= limit.getTime()) : undefined
  const diff = lastEntry && ref ? (lastEntry[metric]! - ref[metric]!) : null

  return (
    <div className="space-y-3 tabular-nums">
      {entries.length === 0 ? (
        <section className="rounded-[20px] bg-surface">
          <EmptyState icon={Scale} title="Noch keine Körperdaten" text="Trage dein Gewicht regelmäßig ein (am besten morgens) – hier siehst du dann den Verlauf.">
            <button onClick={openNew} className="flex h-12 items-center gap-2 rounded-2xl bg-accent px-5 font-semibold text-bg">
              <Plus className="size-5" /> Ersten Eintrag anlegen
            </button>
          </EmptyState>
        </section>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {METRICS.map((x) => {
              const e = latest(x.key)
              return (
                <button
                  key={x.key}
                  onClick={() => setMetric(x.key)}
                  aria-pressed={metric === x.key}
                  className={`rounded-[14px] bg-surface p-3 text-left active:bg-surface-2 ${metric === x.key ? 'shadow-[inset_0_0_0_1.5px_var(--color-accent)]' : ''}`}
                >
                  <div className="flex items-center gap-2 text-[20px] leading-tight font-extrabold">
                    <span className="flex shrink-0 text-accent [&>svg]:size-[18px]">{x.icon}</span>
                    <span className="truncate">{e ? x.fmt(e[x.key]!) : '–'}</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted">{x.label}</div>
                </button>
              )
            })}
          </div>

          <section className="space-y-1 rounded-[20px] bg-surface px-3.5 pt-3 pb-2.5">
            <div className="flex items-baseline justify-between text-xs text-muted">
              <span className="font-semibold">{m.label}</span>
              {diff != null ? (
                <span className={`font-bold ${diff === 0 ? '' : (metric === 'muscleMass' ? diff > 0 : diff < 0) ? 'text-success' : 'text-warn'}`}>
                  {diff > 0 ? '+' : diff < 0 ? '−' : '±'}
                  {formatNumber(Math.round(Math.abs(m.toDisplay(Math.abs(diff))) * 10) / 10)}
                  {metric === 'bodyFat' ? ' %' : metric === 'waist' ? ' cm' : ` ${unit}`} · 30 T.
                </span>
              ) : (
                <span>{series.length} {series.length === 1 ? 'Eintrag' : 'Einträge'}</span>
              )}
            </div>
            {series.length > 1 ? (
              <MetricChart points={series.map((e) => ({ at: e.date, v: e[metric]! }))} label={m.label} fmt={m.fmt} />
            ) : (
              <p className="py-6 text-center text-sm text-muted">Für den Verlauf braucht es mindestens zwei Einträge.</p>
            )}
            {metric === 'weight' && latestWeight && settings?.heightCm && (
              <p className="text-[11px] text-muted">BMI {formatNumber(bmi(latestWeight.weight!, settings.heightCm))}</p>
            )}
            {metric === 'weight' && latestWeight && !settings?.heightCm && (
              <Link to="/settings" className="text-[11px] text-accent">
                Größe für den BMI eintragen ›
              </Link>
            )}
          </section>

          <button onClick={openNew} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent font-semibold text-bg">
            <Plus className="size-5" /> Messung eintragen
          </button>

          <ul className="space-y-1.5">
            {entries.map((e) => (
              <li key={e.id}>
                <button onClick={() => setEditing({ date: e.date })} className="flex w-full items-center gap-3 rounded-[14px] bg-surface px-3 py-2.5 text-left active:bg-surface-2">
                  <span className="w-[86px] shrink-0 text-[13px] font-semibold">
                    {new Date(e.date).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', year: '2-digit' })}
                  </span>
                  <span className="w-[68px] shrink-0 text-right text-sm font-extrabold">{e.weight != null ? mass(e.weight) : '–'}</span>
                  <span className="min-w-0 flex-1 truncate text-right text-[11px] text-muted">
                    {[e.bodyFat != null && `${formatNumber(e.bodyFat)} %`, e.waist != null && `${formatNumber(e.waist)} cm`, e.muscleMass != null && `${mass(e.muscleMass)} Muskel`].filter(Boolean).join(' · ')}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <EntrySheet openAt={editing?.date ?? null} entries={entries} unit={unit} lastWeight={latestWeight?.weight} onClose={() => setEditing(null)} />
    </div>
  )
}

/** Formular für einen Tag. Wechselt man das Datum, werden die Werte dieses Tages geladen (oder ein leeres Formular). */
function EntrySheet({
  openAt,
  entries,
  unit,
  lastWeight,
  onClose,
}: {
  openAt: number | null
  entries: BodyEntry[]
  unit: 'kg' | 'lbs'
  lastWeight?: number
  onClose: () => void
}) {
  const [date, setDate] = useState('')
  const [weight, setWeight] = useState('')
  const [fat, setFat] = useState('')
  const [waist, setWaist] = useState('')
  const [muscle, setMuscle] = useState('')
  const fmt = (n: number | undefined) => (n == null ? '' : formatNumber(n))
  const parse = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number)
    return y && m && d ? new Date(y, m - 1, d).getTime() : null
  }
  const day = parse(date)
  const entry = day == null ? undefined : entries.find((e) => e.date === day)

  const load = (iso: string) => {
    setDate(iso)
    const at = parse(iso)
    const e = at == null ? undefined : entries.find((x) => x.date === at)
    setWeight(fmt(e?.weight != null ? Math.round(kgToDisplay(e.weight, unit) * 10) / 10 : undefined))
    setFat(fmt(e?.bodyFat))
    setWaist(fmt(e?.waist))
    setMuscle(fmt(e?.muscleMass != null ? Math.round(kgToDisplay(e.muscleMass, unit) * 10) / 10 : undefined))
  }

  useEffect(() => {
    if (openAt != null) load(isoDay(openAt))
    // Nur beim Öffnen laden – nicht bei jeder Änderung der Liste (sonst würden Eingaben überschrieben)
    // oxlint-disable-next-line react-hooks/exhaustive-deps, react/exhaustive-effect-dependencies -- bewusst nur bei openAt
  }, [openAt])

  const num = (s: string) => {
    const n = Number(s.replace(',', '.'))
    return s.trim() && Number.isFinite(n) && n > 0 ? n : undefined
  }
  const save = async () => {
    if (day == null) return
    const kg = num(weight)
    const mm = num(muscle)
    await saveBodyEntry(day, { weight: kg != null ? displayToKg(kg, unit) : undefined, bodyFat: num(fat), waist: num(waist), muscleMass: mm != null ? displayToKg(mm, unit) : undefined })
    toast('Gespeichert')
    onClose()
  }

  const field = 'h-12 w-28 rounded-xl bg-surface-2 px-3 text-right text-lg font-bold outline-none'
  return (
    <Sheet open={openAt != null} onClose={onClose} title={entry ? 'Eintrag bearbeiten' : 'Körperdaten eintragen'}>
      <form
        className="space-y-2.5"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label className="flex items-center justify-between">
          <span className="text-sm font-medium">Datum</span>
          <input type="date" value={date} max={isoDay(Date.now())} onChange={(e) => e.target.value && load(e.target.value)} className="h-12 rounded-xl bg-surface-2 px-3 font-semibold outline-none" />
        </label>
        <label className="flex items-center justify-between">
          <span className="text-sm font-medium">Gewicht ({unit})</span>
          <input
            inputMode="decimal"
            autoFocus
            value={weight}
            placeholder={lastWeight != null ? formatNumber(Math.round(kgToDisplay(lastWeight, unit) * 10) / 10) : '0'}
            onChange={(e) => setWeight(e.target.value.replace(/[^0-9.,]/g, ''))}
            className={field}
          />
        </label>
        <label className="flex items-center justify-between">
          <span className="text-sm font-medium">
            Körperfett (%) <span className="text-muted">· optional</span>
          </span>
          <input inputMode="decimal" value={fat} placeholder="–" onChange={(e) => setFat(e.target.value.replace(/[^0-9.,]/g, ''))} className={field} />
        </label>
        <label className="flex items-center justify-between">
          <span className="text-sm font-medium">
            Bauchumfang (cm) <span className="text-muted">· optional</span>
          </span>
          <input inputMode="decimal" value={waist} placeholder="–" onChange={(e) => setWaist(e.target.value.replace(/[^0-9.,]/g, ''))} className={field} />
        </label>
        <label className="flex items-center justify-between">
          <span className="text-sm font-medium">
            Muskelmasse ({unit}) <span className="text-muted">· optional</span>
          </span>
          <input inputMode="decimal" value={muscle} placeholder="–" onChange={(e) => setMuscle(e.target.value.replace(/[^0-9.,]/g, ''))} className={field} />
        </label>
        <button type="submit" disabled={day == null || (!num(weight) && !num(fat) && !num(waist) && !num(muscle))} className="mt-2 h-14 w-full rounded-2xl bg-accent font-semibold text-bg disabled:opacity-40">
          Speichern
        </button>
        {entry && (
          <button
            type="button"
            onClick={async () => {
              await deleteBodyEntry(entry.id)
              toast('Eintrag gelöscht')
              onClose()
            }}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-warn/12 font-semibold text-warn"
          >
            <Trash2 className="size-4" /> Eintrag löschen
          </button>
        )}
      </form>
    </Sheet>
  )
}

/** Lokales Datum als „JJJJ-MM-TT“ für <input type="date"> */
function isoDay(at: number): string {
  const d = new Date(at)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function MetricChart({ points, label, fmt }: { points: { at: number; v: number }[]; label: string; fmt: (v: number) => string }) {
  const W = 330
  const H = 100
  const vals = points.map((p) => p.v)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = max - min || 1
  const t0 = points[0]!.at
  const tSpan = points[points.length - 1]!.at - t0 || 1
  const xy = points.map((p) => [((p.at - t0) / tSpan) * (W - 8) + 4, H - 18 - ((p.v - min) / span) * (H - 30)] as const)
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const last = xy[xy.length - 1]!
  const date = (at: number) => new Date(at).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-[100px] w-full" role="img" aria-label={`${label} von ${fmt(points[0]!.v)} auf ${fmt(points[points.length - 1]!.v)}`}>
      <path d={`M0 12H${W}M0 47H${W}M0 82H${W}`} stroke="#1d2128" strokeWidth="1" />
      <text x="2" y="10" fontSize="9" fill="#8b93a1">{fmt(max)}</text>
      <text x="2" y="80" fontSize="9" fill="#8b93a1">{fmt(min)}</text>
      <path d={line} fill="none" stroke="#4ade80" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {xy.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2" fill="#4ade80" />
      ))}
      <circle cx={last[0]} cy={last[1]} r="4" fill="#4ade80" />
      <text x="4" y={H - 2} fontSize="9" fill="#8b93a1">{date(points[0]!.at)}</text>
      <text x={W - 4} y={H - 2} fontSize="9" fill="#8b93a1" textAnchor="end">{date(points[points.length - 1]!.at)}</text>
    </svg>
  )
}

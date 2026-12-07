import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Scale, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/ui/EmptyState'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { bmi, bodyEntries, dayStart, deleteBodyEntry, saveBodyEntry, weightChange } from '@/db/body'
import { useSettings } from '@/db/settings'
import type { BodyEntry } from '@/db/types'
import { displayToKg, formatNumber, kgToDisplay } from '@/lib/format'

/** Körperdaten: Gewicht (mit Verlauf), Körperfett, Bauchumfang, BMI */
export function BodyView() {
  const settings = useSettings()
  const unit = settings?.unit ?? 'kg'
  const entries = useLiveQuery(() => bodyEntries(), [])
  const [editing, setEditing] = useState<{ date: number } | null>(null)

  if (!entries) return null
  const w = (kg: number) => `${formatNumber(Math.round(kgToDisplay(kg, unit) * 10) / 10)} ${unit}`
  const latestWeight = entries.find((e) => e.weight != null)
  const latestFat = entries.find((e) => e.bodyFat != null)
  const latestWaist = entries.find((e) => e.waist != null)
  const change30 = weightChange(entries, 30)
  const weights = entries.filter((e) => e.weight != null).slice(0, 60).reverse()
  const openNew = () => setEditing({ date: dayStart() })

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
          <div className="grid grid-cols-3 gap-2">
            <Tile value={latestWeight ? w(latestWeight.weight!) : '–'} label="Gewicht" />
            <Tile
              value={change30 == null ? '–' : `${change30 > 0 ? '+' : change30 < 0 ? '−' : '±'}${w(Math.abs(change30))}`}
              label="Veränderung · 30 T."
            />
            {settings?.heightCm && latestWeight ? (
              <Tile value={formatNumber(bmi(latestWeight.weight!, settings.heightCm))} label="BMI" />
            ) : (
              <Link to="/settings" className="rounded-[14px] bg-surface p-3 active:bg-surface-2">
                <div className="text-[22px] leading-tight font-extrabold text-muted">BMI</div>
                <div className="mt-0.5 text-[11px] text-accent">Größe eintragen ›</div>
              </Link>
            )}
          </div>

          {(latestFat || latestWaist) && (
            <div className="grid grid-cols-2 gap-2">
              <Tile value={latestFat ? `${formatNumber(latestFat.bodyFat!)} %` : '–'} label="Körperfett" />
              <Tile value={latestWaist ? `${formatNumber(latestWaist.waist!)} cm` : '–'} label="Bauchumfang" />
            </div>
          )}

          {weights.length > 1 && (
            <section className="space-y-1 rounded-[20px] bg-surface px-3.5 pt-3 pb-2.5">
              <div className="flex justify-between text-xs text-muted">
                <span>Gewichtsverlauf</span>
                <span>{weights.length} Einträge</span>
              </div>
              <WeightChart points={weights.map((e) => ({ at: e.date, kg: e.weight! }))} unit={unit} />
            </section>
          )}

          <button onClick={openNew} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-accent font-semibold text-bg">
            <Plus className="size-5" /> Heute eintragen
          </button>

          <ul className="space-y-1.5">
            {entries.map((e) => (
              <li key={e.id}>
                <button onClick={() => setEditing({ date: e.date })} className="flex w-full items-center gap-3 rounded-[14px] bg-surface px-3 py-2.5 text-left active:bg-surface-2">
                  <span className="w-[86px] shrink-0 text-[13px] font-semibold">
                    {new Date(e.date).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', year: '2-digit' })}
                  </span>
                  <span className="flex-1 text-right text-sm font-extrabold">{e.weight != null ? w(e.weight) : '–'}</span>
                  <span className="w-[104px] shrink-0 text-right text-[11px] text-muted">
                    {[e.bodyFat != null && `${formatNumber(e.bodyFat)} %`, e.waist != null && `${formatNumber(e.waist)} cm`].filter(Boolean).join(' · ')}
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
  }

  useEffect(() => {
    if (openAt != null) load(isoDay(openAt))
    // Nur beim Öffnen laden – nicht bei jeder Änderung der Liste (sonst würden Eingaben überschrieben)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openAt])

  const num = (s: string) => {
    const n = Number(s.replace(',', '.'))
    return s.trim() && Number.isFinite(n) && n > 0 ? n : undefined
  }
  const save = async () => {
    if (day == null) return
    const kg = num(weight)
    await saveBodyEntry(day, { weight: kg != null ? displayToKg(kg, unit) : undefined, bodyFat: num(fat), waist: num(waist) })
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
        <button type="submit" disabled={day == null || (!num(weight) && !num(fat) && !num(waist))} className="mt-2 h-14 w-full rounded-2xl bg-accent font-semibold text-bg disabled:opacity-40">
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

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-[14px] bg-surface p-3">
      <div className="truncate text-[20px] leading-tight font-extrabold">{value}</div>
      <div className="mt-0.5 text-[11px] text-muted">{label}</div>
    </div>
  )
}

function WeightChart({ points, unit }: { points: { at: number; kg: number }[]; unit: 'kg' | 'lbs' }) {
  const W = 330
  const H = 100
  const vals = points.map((p) => p.kg)
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const span = max - min || 1
  const t0 = points[0]!.at
  const tSpan = points[points.length - 1]!.at - t0 || 1
  const xy = points.map((p) => [((p.at - t0) / tSpan) * (W - 8) + 4, H - 18 - ((p.kg - min) / span) * (H - 30)] as const)
  const line = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const last = xy[xy.length - 1]!
  const label = (kg: number) => formatNumber(Math.round(kgToDisplay(kg, unit) * 10) / 10)
  const date = (at: number) => new Date(at).toLocaleDateString('de-DE', { day: 'numeric', month: 'numeric' })
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-[100px] w-full" role="img" aria-label={`Gewicht von ${label(points[0]!.kg)} auf ${label(points[points.length - 1]!.kg)} ${unit}`}>
      <path d={`M0 12H${W}M0 47H${W}M0 82H${W}`} stroke="#1d2128" strokeWidth="1" />
      <text x="2" y="10" fontSize="9" fill="#8b93a1">{label(max)}</text>
      <text x="2" y="80" fontSize="9" fill="#8b93a1">{label(min)}</text>
      <path d={line} fill="none" stroke="#60a5fa" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {xy.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="2" fill="#60a5fa" />
      ))}
      <circle cx={last[0]} cy={last[1]} r="4" fill="#60a5fa" />
      <text x="4" y={H - 2} fontSize="9" fill="#8b93a1">{date(points[0]!.at)}</text>
      <text x={W - 4} y={H - 2} fontSize="9" fill="#8b93a1" textAnchor="end">{date(points[points.length - 1]!.at)}</text>
    </svg>
  )
}

import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { addCardioSession, deleteCardioSession, updateCardioSession } from '@/db/cardio'
import type { CardioSession } from '@/db/types'
import { CARDIO_INTENSITIES, CARDIO_INTENSITY_LABELS, CARDIO_TYPES, CARDIO_TYPE_LABELS, type CardioIntensity, type CardioType } from '@/domain/cardio'

const dateValue = (ms: number) => {
  const d = new Date(ms)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Eine Ausdauereinheit erfassen oder bearbeiten */
export function CardioSheet({ value, onClose }: { value: CardioSession | 'new' | null; onClose: () => void }) {
  if (!value) return null
  // key: beim Wechsel der Einheit wird das Formular neu aufgebaut
  return <Form key={value === 'new' ? 'new' : value.id} existing={value === 'new' ? undefined : value} onClose={onClose} />
}

function Form({ existing, onClose }: { existing?: CardioSession; onClose: () => void }) {
  const [type, setType] = useState<CardioType>(existing?.type ?? 'run')
  const [minutes, setMinutes] = useState(existing ? String(existing.minutes) : '')
  const [intensity, setIntensity] = useState<CardioIntensity>(existing?.intensity ?? 'easy')
  const [date, setDate] = useState(dateValue(existing?.date ?? Date.now()))
  const [avgHr, setAvgHr] = useState(existing?.avgHr ? String(existing.avgHr) : '')
  const [rpe, setRpe] = useState(existing?.rpe ? String(existing.rpe) : '')
  const [distance, setDistance] = useState(existing?.distanceKm ? String(existing.distanceKm).replace('.', ',') : '')
  const [error, setError] = useState('')

  const num = (s: string) => Number(s.replace(',', '.'))
  const field = 'h-10 w-full min-w-0 rounded-xl bg-surface-2 px-2.5 text-[14px] outline-none'
  const head = 'mb-1 block text-[10px] font-bold tracking-wider text-muted uppercase'

  const save = async () => {
    const min = num(minutes)
    if (!Number.isFinite(min) || min < 1) return setError('Gib die Dauer in Minuten an.')
    const [y, m, d] = date.split('-').map(Number)
    // Uhrzeit bleibt bei einer bearbeiteten Einheit erhalten, sonst jetzt
    const base = existing ? new Date(existing.date) : new Date()
    const at = new Date(y!, m! - 1, d!, base.getHours(), base.getMinutes()).getTime()
    const input = { date: at, type, minutes: min, intensity, avgHr: avgHr ? num(avgHr) : undefined, rpe: rpe ? num(rpe) : undefined, distanceKm: distance ? num(distance) : undefined }
    if (existing) await updateCardioSession(existing.id, input)
    else await addCardioSession(input)
    onClose()
  }

  return (
    <Sheet open onClose={onClose} title={existing ? 'Einheit bearbeiten' : 'Einheit erfassen'}>
      <div className="grid grid-cols-2 gap-2">
        <label>
          <span className={head}>Art</span>
          <select value={type} onChange={(e) => setType(e.target.value as CardioType)} className={field} aria-label="Art">
            {CARDIO_TYPES.map((t) => (
              <option key={t} value={t}>
                {CARDIO_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className={head}>Datum</span>
          <input type="date" value={date} max={dateValue(Date.now())} onChange={(e) => e.target.value && setDate(e.target.value)} className={field} aria-label="Datum" />
        </label>
        <label>
          <span className={head}>Dauer (Min.)</span>
          <input
            inputMode="numeric"
            value={minutes}
            onChange={(e) => {
              setMinutes(e.target.value.replace(/\D/g, '').slice(0, 4))
              setError('')
            }}
            placeholder="z. B. 45"
            className={field}
            aria-label="Dauer in Minuten"
          />
        </label>
        <label>
          <span className={head}>Distanz (km, optional)</span>
          <input inputMode="decimal" value={distance} onChange={(e) => setDistance(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))} placeholder="z. B. 6,5" className={field} aria-label="Distanz in Kilometern" />
        </label>
      </div>

      <h3 className={`${head} mt-3`}>Intensität</h3>
      <div role="radiogroup" aria-label="Intensität" className="flex rounded-xl bg-surface-2 p-1">
        {CARDIO_INTENSITIES.map((k) => (
          <button key={k} role="radio" aria-checked={intensity === k} onClick={() => setIntensity(k)} className={`h-10 flex-1 rounded-lg text-sm font-medium ${intensity === k ? 'bg-accent text-bg' : 'text-muted'}`}>
            {CARDIO_INTENSITY_LABELS[k].label}
          </button>
        ))}
      </div>
      <p className="mt-1 text-[12px] text-muted">{CARDIO_INTENSITY_LABELS[intensity].hint}{intensity === 'hard' ? ' · zählt doppelt fürs Wochenziel' : ''}</p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <label>
          <span className={head}>Ø Puls (optional)</span>
          <input inputMode="numeric" value={avgHr} onChange={(e) => setAvgHr(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="bpm" className={field} aria-label="Durchschnittspuls" />
        </label>
        <label>
          <span className={head}>Anstrengung 1–10</span>
          <input inputMode="numeric" value={rpe} onChange={(e) => setRpe(e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="RPE" className={field} aria-label="Anstrengung" />
        </label>
      </div>

      {error && (
        <p role="alert" className="mt-3 text-[13px] text-warn">
          {error}
        </p>
      )}
      <button onClick={() => void save()} className="mt-4 h-12 w-full rounded-xl bg-accent text-sm font-bold text-bg">
        Speichern
      </button>
      {existing && (
        <button
          onClick={async () => {
            if (!window.confirm('Diese Einheit löschen?')) return
            await deleteCardioSession(existing.id)
            onClose()
          }}
          className="mt-2 flex h-10 w-full items-center justify-center gap-1.5 rounded-xl text-[13px] font-semibold text-warn"
        >
          <Trash2 className="size-4" /> Einheit löschen
        </button>
      )}
    </Sheet>
  )
}

import { Star } from 'lucide-react'

export const RATING_LABELS = ['', 'Schlecht', 'Eher schlecht', 'Okay', 'Gut', 'Sehr gut']

/** 1–5 Sterne. Mit `onChange` bedienbar (erneutes Tippen auf den gewählten Stern löscht die Wahl), sonst nur Anzeige. */
export function StarRating({ value, onChange, size = 28 }: { value?: number; onChange?: (v: number | undefined) => void; size?: number }) {
  return (
    <div className="flex items-center gap-1" role={onChange ? 'radiogroup' : 'img'} aria-label={value ? `${value} von 5 Sternen` : 'Keine Bewertung'}>
      {[1, 2, 3, 4, 5].map((n) => {
        const on = (value ?? 0) >= n
        const star = <Star style={{ width: size, height: size }} className={on ? 'fill-warn text-warn' : 'text-muted/50'} strokeWidth={1.75} />
        return onChange ? (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} ${n === 1 ? 'Stern' : 'Sterne'} – ${RATING_LABELS[n]}`}
            onClick={() => onChange(value === n ? undefined : n)}
            className="flex size-11 items-center justify-center rounded-lg active:bg-surface-2"
          >
            {star}
          </button>
        ) : (
          <span key={n} className="flex">
            {star}
          </span>
        )
      })}
    </div>
  )
}

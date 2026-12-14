import { useEffect, useState } from 'react'
import { formatNumber } from '@/lib/format'

interface Props {
  value: number
  onChange: (v: number) => void
  label: string
  min?: number
  max?: number
  /** Kommazahlen erlauben (Gewicht) */
  decimal?: boolean
  className?: string
  /** onChange auch melden, wenn der eingegebene Wert gleich bleibt (z. B. bewusst „0“ eingetragen) */
  reportSame?: boolean
}

/**
 * Zahl, die man antippen und per Tastatur überschreiben kann (Komma oder Punkt).
 * Übernommen wird beim Verlassen des Felds bzw. mit „Fertig/Enter“; ungültige Eingaben fallen auf den alten Wert zurück.
 */
export function NumberInput({ value, onChange, label, min = 0, max = 9999, decimal = false, className = '', reportSame = false }: Props) {
  const [draft, setDraft] = useState<string | null>(null)
  // Wurde seit dem Antippen wirklich etwas getippt? (Nur antippen und verlassen ist keine Eingabe)
  const [typed, setTyped] = useState(false)
  // Ändert sich der Wert von außen (z. B. per +/−), verwerfen wir einen alten Entwurf
  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- Wert von außen geändert → Entwurf verwerfen
  useEffect(() => setDraft(null), [value])

  const commit = () => {
    if (draft === null) return
    const n = Number(draft.replace(',', '.').replace('−', '-'))
    setDraft(null)
    if (draft.trim() === '' || !Number.isFinite(n)) return
    const rounded = decimal ? Math.round(n * 100) / 100 : Math.round(n)
    const clamped = Math.min(max, Math.max(min, rounded))
    if (clamped !== value || (reportSame && typed)) onChange(clamped)
  }

  return (
    <input
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      enterKeyHint="done"
      aria-label={label}
      value={draft ?? formatNumber(value)}
      onFocus={(e) => {
        setTyped(false)
        setDraft(formatNumber(value))
        e.currentTarget.select()
      }}
      // Minus nur, wenn negative Werte erlaubt sind (z. B. Unterstützung bei Klimmzügen)
      onChange={(e) => {
        setTyped(true)
        setDraft(e.target.value.replace(min < 0 ? /[^0-9.,\-−]/g : /[^0-9.,]/g, ''))
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') {
          setDraft(null)
          e.currentTarget.blur()
        }
      }}
      className={`w-full min-w-0 bg-transparent text-center tabular-nums outline-none focus:rounded-md focus:bg-border/60 ${className}`}
    />
  )
}

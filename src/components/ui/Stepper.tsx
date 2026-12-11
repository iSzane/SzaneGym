import { Minus, Plus } from 'lucide-react'
import { stackMove } from '@/domain/machines'
import { NumberInput } from './NumberInput'

interface Props {
  value: number
  onChange: (v: number) => void
  step?: number
  min?: number
  max?: number
  /** Kommazahlen bei Tastatureingabe erlauben */
  decimal?: boolean
  label: string
  size?: 'md' | 'lg'
  /** Gerätestufen (in der Anzeige-Einheit): −/+ springen von Stufe zu Stufe */
  stack?: number[]
}

/** Große −/+ Bedienung – die Zahl selbst kann man antippen und per Tastatur eingeben */
export function Stepper({ value, onChange, step = 1, min = 0, max = 999, decimal = false, label, size = 'md', stack }: Props) {
  const clamp = (v: number) => Math.min(max, Math.max(min, Math.round(v * 100) / 100))
  const down = stackMove(stack, value, -1, step)
  const up = stackMove(stack, value, 1, step)
  const btn = size === 'lg' ? 'size-14' : 'size-11'
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button
        type="button"
        className={`${btn} flex items-center justify-center rounded-xl bg-surface-2 active:bg-border disabled:opacity-30`}
        aria-label={`${label} verringern`}
        disabled={value <= min || down == null}
        onClick={() => down != null && onChange(clamp(down))}
      >
        <Minus className="size-5" />
      </button>
      <NumberInput
        label={label}
        value={value}
        onChange={onChange}
        min={min}
        max={max}
        decimal={decimal}
        className={`h-9 w-16 font-semibold ${size === 'lg' ? 'text-2xl' : 'text-lg'}`}
      />
      <button
        type="button"
        className={`${btn} flex items-center justify-center rounded-xl bg-surface-2 active:bg-border disabled:opacity-30`}
        aria-label={`${label} erhöhen`}
        disabled={value >= max || up == null}
        onClick={() => up != null && onChange(clamp(up))}
      >
        <Plus className="size-5" />
      </button>
    </div>
  )
}

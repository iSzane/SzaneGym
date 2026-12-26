import { Info } from 'lucide-react'
import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import type { SuggestionReason, SuggestionType } from '@/db/types'
import type { LoadKind } from '@/domain/load'
import { explainSuggestion } from '@/lib/explainSuggestion'

/** Kleines Info-Symbol: öffnet die Erklärung, warum diese Empfehlung gemacht wurde. */
export function SuggestionInfo({
  name,
  type,
  reason,
  kind,
  unit,
  next,
}: {
  name: string
  type: SuggestionType
  reason: SuggestionReason | undefined
  kind: LoadKind
  unit: 'kg' | 'lbs'
  next?: number
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation()
          setOpen(true)
        }}
        className="tap-44 flex size-8 shrink-0 items-center justify-center rounded-full text-muted active:bg-surface-2"
        aria-label={`Warum diese Empfehlung für ${name}?`}
      >
        <Info className="size-[18px]" />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Warum diese Empfehlung?">
        <p className="mb-3 text-sm font-semibold text-suggest">{name}</p>
        <div className="space-y-3 text-sm leading-relaxed">
          {explainSuggestion(type, reason, kind, unit, next).map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </div>
      </Sheet>
    </>
  )
}

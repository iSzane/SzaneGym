import { TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { RATING_LABELS, StarRating } from '@/components/ui/StarRating'
import type { WorkoutFeedback } from '@/db/workouts'

/** „Training beenden?“ mit Hinweis auf offene Sätze, Bewertung und Notiz */
export function FinishSheet({
  open,
  openSets,
  skippedCount,
  onClose,
  onFinish,
  onDiscard,
}: {
  open: boolean
  openSets: number
  skippedCount: number
  onClose: () => void
  onFinish: (feedback: WorkoutFeedback) => void
  onDiscard: () => void
}) {
  const [rating, setRating] = useState<number | undefined>()
  const [notes, setNotes] = useState('')
  return (
    <Sheet open={open} onClose={onClose} title="Training beenden?">
      <div className="mb-5 space-y-1.5">
        {openSets > 0 ? (
          <p className="flex items-center gap-2 font-semibold text-danger">
            <TriangleAlert className="size-5 shrink-0" />
            <span>{`Noch ${openSets} ${openSets === 1 ? 'offener Satz' : 'offene Sätze'} – ${openSets === 1 ? 'er wird' : 'sie werden'} nicht gespeichert.`}</span>
          </p>
        ) : (
          <p className="text-muted">Alle Sätze erledigt. Stark! 💪</p>
        )}
        {skippedCount > 0 && <p className="text-muted">{`${skippedCount} ${skippedCount === 1 ? 'Übung wurde' : 'Übungen wurden'} übersprungen.`}</p>}
      </div>
      <div className="mb-4 rounded-2xl bg-surface-2 p-3">
        <p className="text-sm font-semibold">Wie war das Training?</p>
        <div className="mt-1 flex items-center justify-between">
          <StarRating value={rating} onChange={setRating} />
          <span className="text-sm font-semibold text-warn">{rating ? RATING_LABELS[rating] : ''}</span>
        </div>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={rating ? 'Warum? Notiz zum Training (optional)' : 'Notiz zum Training (optional)'}
          rows={2}
          maxLength={500}
          className="mt-2 w-full rounded-xl bg-surface p-3 text-base outline-none"
        />
      </div>
      <button onClick={() => onFinish({ rating, notes })} className="mb-2 h-14 w-full rounded-2xl bg-accent text-base font-bold text-bg">
        Training beenden
      </button>
      <button onClick={onClose} className="mb-1 h-12 w-full rounded-xl bg-surface-2 font-semibold">
        Weiter trainieren
      </button>
      <button
        onClick={onDiscard}
        className="h-12 w-full rounded-xl text-warn"
      >
        Training verwerfen
      </button>
    </Sheet>
  )
}

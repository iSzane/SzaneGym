import { Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { lastSeenVersion, markVersionSeen, notesSince } from '@/app/whatsNew'
import { Sheet } from '@/components/ui/Sheet'
import { firstWorkoutAt } from '@/db/onboarding'

export function WhatsNewSheet({ notes, open, onClose }: { notes: string[]; open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open && notes.length > 0} onClose={onClose} title={`Neu in Version ${__APP_VERSION__}`}>
      <div className="mb-4 flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent">
          <Sparkles className="size-6" />
        </span>
        <p className="text-muted">Das hat sich für dich geändert.</p>
      </div>
      <ul className="mb-5 space-y-2.5">
        {notes.map((n) => (
          <li key={n} className="flex gap-2.5 text-[15px] leading-snug">
            <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
            <span>{n}</span>
          </li>
        ))}
      </ul>
      <button onClick={onClose} className="h-14 w-full rounded-2xl bg-accent font-semibold text-bg">
        Alles klar
      </button>
    </Sheet>
  )
}

/**
 * Neuerungen, die nach einem Update noch zu zeigen sind (leer = keine). Wer die App zum ersten Mal öffnet,
 * bekommt den Rundgang und keine Neuerungen; gemerkt wird die Version erst beim Schließen.
 */
export function useWhatsNew(): { notes: string[]; close: () => void } {
  const [notes, setNotes] = useState<string[]>([])
  useEffect(() => {
    let active = true
    void (async () => {
      const seen = lastSeenVersion()
      // Vor 0.40 wurde die Version nicht gemerkt: Wer schon Trainings hat, kommt von einer älteren Fassung
      const from = seen ?? ((await firstWorkoutAt()) == null ? __APP_VERSION__ : '0.39.0')
      const next = notesSince(from, __APP_VERSION__)
      if (!active) return
      if (next.length === 0) markVersionSeen()
      setNotes(next)
    })()
    return () => {
      active = false
    }
  }, [])
  return {
    notes,
    close: () => {
      markVersionSeen()
      setNotes([])
    },
  }
}

import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'
import { setSetting } from '@/db/settings'
import { useBackClose } from '@/platform/backButton'
import { TUTORIAL_STEPS } from './tutorialSteps'
import { useTutorial } from './tutorialStore'

/**
 * Rundgang durch die App: Schritt für Schritt wird die passende Seite geöffnet, unten erklärt eine Karte,
 * was man dort findet. Überspringen (auch per Zurück-Taste) und Fertig merken sich, dass er gesehen wurde.
 */
export function Tutorial() {
  const { open, step } = useTutorial()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const current = TUTORIAL_STEPS[step]

  const close = () => {
    useTutorial.setState({ open: false, step: 0 })
    void setSetting('tutorialDone', true)
    navigate('/', { replace: true })
  }
  useBackClose(open, close)

  // Die Seite des Schritts im Hintergrund zeigen
  useEffect(() => {
    if (open && current && pathname !== current.path) navigate(current.path, { replace: true })
  }, [open, current, pathname, navigate])

  if (!open || !current) return null
  const last = step === TUTORIAL_STEPS.length - 1
  const Icon = current.icon
  const go = (to: number) => useTutorial.setState({ step: to })

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      {/* Hintergrund nur abdunkeln, nicht schließen: versehentliches Tippen soll den Rundgang nicht beenden */}
      <div className="absolute inset-0 bg-black/45" aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Rundgang: ${current.title}`}
        className="pb-safe relative w-full max-w-lg rounded-t-3xl border-t border-border bg-surface"
      >
        <div className="px-5 pt-4 pb-5">
          <div className="mb-3 flex items-center gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent">
              <Icon className="size-6" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-bold tracking-wider text-muted">
                RUNDGANG · {step + 1} / {TUTORIAL_STEPS.length}
              </p>
              <h2 className="text-lg leading-tight font-bold">{current.title}</h2>
            </div>
            {!last && (
              <button onClick={close} className="-mr-2 h-11 px-2 text-sm font-semibold text-muted">
                Überspringen
              </button>
            )}
          </div>

          <ul className="mb-4 space-y-2">
            {current.points.map((p) => (
              <li key={p} className="flex gap-2.5 text-[15px] leading-snug">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
                <span>{p}</span>
              </li>
            ))}
          </ul>

          <div className="mb-4 flex justify-center gap-1.5" aria-hidden>
            {TUTORIAL_STEPS.map((s, i) => (
              <span key={s.title} className={`h-1.5 rounded-full transition-all ${i === step ? 'w-5 bg-accent' : 'w-1.5 bg-border'}`} />
            ))}
          </div>

          <div className="flex gap-3">
            {step > 0 && (
              <button className="h-14 flex-1 rounded-2xl border border-border bg-surface-2 font-semibold" onClick={() => go(step - 1)}>
                Zurück
              </button>
            )}
            <button className="h-14 flex-[2] rounded-2xl bg-accent font-semibold text-bg" onClick={() => (last ? close() : go(step + 1))}>
              {last ? 'Los geht’s' : step === 0 ? 'Rundgang starten' : 'Weiter'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}

import type { ReactNode } from 'react'

/**
 * Körper-Symbole im Linienstil von lucide (wie „Biceps Flexed“): 24er-Raster, 2 px Strich, runde Enden,
 * eine klare Umrisslinie plus ein, zwei Muskel-Linien im Inneren.
 */
function LineIcon({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {children}
    </svg>
  )
}

type P = { className?: string }

/** Brust: zwei Brustmuskeln, Brustbein in der Mitte */
export function ChestLine({ className }: P) {
  return (
    <LineIcon className={className}>
      <path d="M4 3.5c-.7 4-.6 8 .6 11.6C5.8 18.7 8.6 21 12 21.5c3.4-.5 6.2-2.8 7.4-6.4 1.2-3.6 1.3-7.6.6-11.6" />
      <path d="M4.6 8.8c1.9 2.6 5 3.3 7.4 1.6 2.4 1.7 5.5 1 7.4-1.6" />
      <path d="M4 3.5c2.7.9 5.3 1.1 8 .4 2.7.7 5.3.5 8-.4" />
      <path d="M12 3.9v6.5" />
    </LineIcon>
  )
}

/** Rücken: V-Form mit Wirbelsäule und Latissimus */
export function BackLine({ className }: P) {
  return (
    <LineIcon className={className}>
      <circle cx="12" cy="4" r="2.3" />
      <path d="M2.8 9.2c0-1.5 1-2.6 2.5-2.8 2.2-.3 4.4-.4 6.7-.4s4.5.1 6.7.4c1.5.2 2.5 1.3 2.5 2.8l-3.4 10.2c-.4 1.3-1.6 2.1-2.9 2.1H9.1c-1.3 0-2.5-.8-2.9-2.1Z" />
      <path d="M12 9v9.5" />
      <path d="M6.3 10.4c1.8.9 3.2 2.9 3.8 5.4" />
      <path d="M17.7 10.4c-1.8.9-3.2 2.9-3.8 5.4" />
    </LineIcon>
  )
}

/** Bauch: Sixpack */
export function CoreLine({ className }: P) {
  return (
    <LineIcon className={className}>
      <path d="M5 2.5c0 6.6.7 12.8 2.8 19h8.4c2.1-6.2 2.8-12.4 2.8-19" />
      <path d="M12 4.5v15" />
      <path d="M6.2 8.3c1.9.7 3.8.9 5.8.3 2 .6 3.9.4 5.8-.3" />
      <path d="M6.8 13.6c1.7.6 3.5.8 5.2.3 1.7.5 3.5.3 5.2-.3" />
    </LineIcon>
  )
}

/** Beine: beide Beine von vorn mit Quadrizeps-Linie */
export function LegsLine({ className }: P) {
  return (
    <LineIcon className={className}>
      <path d="M3.6 2c-.2 3.6.4 6.7 1.7 9.6-.9 1.8-1.1 3.7-.5 5.7L5.9 21h2.5l.5-3.7c.3-2-.1-3.7-.7-5.5 1-3.1 1.6-6.5 1.8-9.8Z" />
      <path d="M20.4 2c.2 3.6-.4 6.7-1.7 9.6.9 1.8 1.1 3.7.5 5.7L18.1 21h-2.5l-.5-3.7c-.3-2 .1-3.7.7-5.5-1-3.1-1.6-6.5-1.8-9.8Z" />
      <path d="M6.3 4.6c.5 1.7.5 3.5 0 5.3" />
      <path d="M17.7 4.6c-.5 1.7-.5 3.5 0 5.3" />
    </LineIcon>
  )
}

/** Po: zwei Gesäßhälften mit Falte */
export function GlutesLine({ className }: P) {
  return (
    <LineIcon className={className}>
      <path d="M3.6 4.5c2.6 1 5.4 1.5 8.4 1.5s5.8-.5 8.4-1.5c.9 2.6 1.3 5.2 1 7.6-.5 4-3.4 6.9-7 6.9-1 0-1.8-.3-2.4-.8-.6.5-1.4.8-2.4.8-3.6 0-6.5-2.9-7-6.9-.3-2.4.1-5 1-7.6Z" />
      <path d="M12 9.2v9" />
    </LineIcon>
  )
}

/** Schultern: Kopf, Schultern mit runden Deltamuskeln */
export function ShouldersLine({ className }: P) {
  return (
    <LineIcon className={className}>
      <circle cx="12" cy="6" r="3.2" />
      <path d="M2.5 21v-3.5c0-3.6 2.4-6.2 6-6.2h7c3.6 0 6 2.6 6 6.2V21" />
      <path d="M7.4 11.5c-1.6 1.6-2 3.9-1.3 6.2" />
      <path d="M16.6 11.5c1.6 1.6 2 3.9 1.3 6.2" />
    </LineIcon>
  )
}

/** Waden: Unterschenkel von der Seite mit Wadenbauch und Fuß */
export function CalvesLine({ className }: P) {
  return (
    <LineIcon className={className}>
      <path d="M8 2c-.4 3.2.4 5.4 1.5 7.6 1.3 2.6 1 5.2-.1 7.6l-.7 1.6c-.4 1 .3 2.2 1.4 2.2h9.2c.7 0 1-.8.6-1.3-.8-1.1-2.3-1.6-3.6-1.9-.9-.2-1.4-1-1.3-1.9L15.5 2" />
      <path d="M10.4 6.2c1.6 1.7 2.4 4.1 1.9 6.8" />
    </LineIcon>
  )
}

/** Oberkörper: Kopf und V-Rumpf mit Brust- und Bauchlinie */
export function UpperBodyLine({ className }: P) {
  return (
    <LineIcon className={className}>
      <circle cx="12" cy="4.5" r="2.5" />
      <path d="M3.5 10.2c0-1.8 1.4-3.2 3.2-3.2h10.6c1.8 0 3.2 1.4 3.2 3.2l-2.2 8.8c-.4 1.5-1.7 2.5-3.2 2.5H8.9c-1.5 0-2.8-1-3.2-2.5Z" />
      <path d="M7.6 11c1.4 1 2.9 1.2 4.4.5 1.5.7 3 .5 4.4-.5" />
      <path d="M12 13v6.5" />
    </LineIcon>
  )
}

/** Bein: einzelnes Bein von der Seite (Gegenstück zum Bizeps-Arm) – Oberschenkel waagerecht, Unterschenkel mit Wade, Fuß */
export function LegSideLine({ className }: P) {
  return (
    <LineIcon className={className}>
      <path d="M20.5 2.5C16 2.3 10 3 7 4.6 5 5.7 4.2 7.6 4.6 9.6c.4 2.9 0 6.2-1 9-1.3.5-2 1.2-1.7 2 .2.6.9.8 1.6.8l5.1-.4c0-1.4.3-2.6.7-3.8C10.4 15.4 12.1 13.1 11 10.4c.7.6 1.6.8 2.5.6C17.9 11.4 21.8 9.9 22.5 7Z" />
      <path d="M7.2 8.2c2.7-1.9 5.9-3 9.3-3.3" />
    </LineIcon>
  )
}

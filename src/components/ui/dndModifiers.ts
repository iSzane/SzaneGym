import type { Modifier } from '@dnd-kit/core'

/** Nur vertikal verschieben (spart das Zusatzpaket @dnd-kit/modifiers). */
export const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 })

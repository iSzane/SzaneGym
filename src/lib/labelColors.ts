/** Auswahl für die Schriftfarbe des Tag-Kürzels (Standard = Grün der App) */
export const LABEL_COLORS: [name: string, hex: string][] = [
  ['Grün', '#4ade80'],
  ['Blau', '#60a5fa'],
  ['Türkis', '#2dd4bf'],
  ['Gelb', '#facc15'],
  ['Orange', '#fb923c'],
  ['Rot', '#f87171'],
  ['Rosa', '#f472b6'],
  ['Lila', '#c084fc'],
  ['Weiß', '#f2f4f7'],
]

export const DEFAULT_LABEL_COLOR = LABEL_COLORS[0]![1]

/** Inline-Stil für ein Kürzel: Schrift in der Farbe, Hintergrund dezent in derselben Farbe */
export function labelStyle(hex: string | undefined): { color: string; backgroundColor: string } {
  const c = hex ?? DEFAULT_LABEL_COLOR
  return { color: c, backgroundColor: `color-mix(in srgb, ${c} 14%, transparent)` }
}

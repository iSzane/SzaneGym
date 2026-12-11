// Gewichtsstufen von Geräten – reine Funktionen, keine Datenbank.

const round = (n: number) => Math.round(n * 100) / 100

/** Sortiert, ohne Duplikate und ohne ungültige Werte */
export function normalizeWeights(list: number[]): number[] {
  return [...new Set(list.filter((w) => Number.isFinite(w) && w > 0 && w <= 1000).map(round))].sort((a, b) => a - b)
}

/** Stufen aus Start, Schritt und Maximum, z. B. 10, 20 … 100 */
export function generateStack(start: number, step: number, max: number): number[] {
  if (!(step > 0) || !(start > 0) || max < start) return []
  const out: number[] = []
  for (let w = start; w <= max + 1e-9 && out.length < 200; w = round(w + step)) out.push(round(w))
  return out
}

/** „10, 20, 30,5“ bzw. mit Leerzeichen/Semikolon/Zeilenumbruch → Zahlen (Komma als Dezimalzeichen nur ohne Leerzeichen dahinter) */
export function parseWeights(text: string): number[] {
  // „40,50,60,70“ (nur Kommas, mehrere) ist eine Liste; „42,5“ bzw. „10 20 42,5“ enthält ein Dezimalkomma
  const commaList = !/[\s;]/.test(text.trim()) && (text.match(/,/g)?.length ?? 0) >= 2
  const nums = (commaList ? text : text.replace(/(\d),(\d)/g, '$1.$2'))
    .split(/[\s,;]+/)
    .map((t) => Number(t))
  return normalizeWeights(nums)
}

/** Nächste Stufe über `weight` (n Stufen weiter); undefined, wenn es keine mehr gibt */
export function stepUp(weights: number[], weight: number, n = 1): number | undefined {
  const above = weights.filter((w) => w > weight + 1e-9)
  return above.length ? above[Math.min(n, above.length) - 1] : undefined
}

/** Nächste Stufe unter `weight`; undefined, wenn es keine tiefere gibt */
export function stepDown(weights: number[], weight: number): number | undefined {
  const below = weights.filter((w) => w < weight - 1e-9)
  return below.length ? below[below.length - 1] : undefined
}

/**
 * +/− an einem Gerät: nächste Stufe nach oben bzw. unten; ohne Stufen (weniger als 2) der freie Schritt.
 * undefined = es gibt in diese Richtung keine Stufe mehr (Taste deaktivieren).
 */
export function stackMove(stack: number[] | undefined, value: number, dir: 1 | -1, step: number): number | undefined {
  if (stack && stack.length > 1) return dir > 0 ? stepUp(stack, value) : stepDown(stack, value)
  return round(value + dir * step)
}

/** Nächstliegende Stufe (bei Gleichstand die leichtere) */
export function nearestStep(weights: number[], weight: number): number {
  return weights.reduce((best, w) => (Math.abs(w - weight) < Math.abs(best - weight) - 1e-9 ? w : best), weights[0]!)
}

/** Größter Abstand zwischen zwei Stufen – als grober Gewichtsschritt für Anzeigen */
export function typicalStep(weights: number[]): number | undefined {
  if (weights.length < 2) return undefined
  const counts = new Map<number, number>()
  for (let i = 1; i < weights.length; i++) {
    const d = round(weights[i]! - weights[i - 1]!)
    counts.set(d, (counts.get(d) ?? 0) + 1)
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]![0]
}

/** „2,5“ bzw. „2,5 2,5“ → Zusatzgewichte (Duplikate erlaubt, höchstens 4 Stifte) */
export function parseAddOns(text: string): number[] {
  return text
    .replace(/(\d),(\d)/g, '$1.$2')
    .split(/[\s,;]+/)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0 && n <= 50)
    .map(round)
    .slice(0, 4)
}

/** Alle einstellbaren Gewichte: Platten plus jede Summe der Zusatzgewichte (2,5 + 2,5 → +0 / +2,5 / +5) */
/**
 * Einstellbare Gewichte so, wie die Übung sie zählt. Bei Körpergewichtsübungen ist ein Gerätestapel
 * eine Unterstützung (Dip-/Klimmzug-Maschine): mehr Platten = leichter, also negativ (−82 … −5) plus 0 = ohne Unterstützung.
 */
export function loadSteps(weights: number[], addOns: number[] | undefined, bodyweight: boolean): number[] {
  const all = effectiveWeights(weights, addOns)
  if (!bodyweight || all.length === 0) return all
  return [...all.map((w) => -w).reverse(), 0]
}

export function effectiveWeights(weights: number[], addOns: number[] | undefined): number[] {
  if (!addOns?.length) return weights
  let sums = [0]
  for (const a of addOns) sums = [...sums, ...sums.map((s) => round(s + a))]
  return normalizeWeights(weights.flatMap((w) => sums.map((s) => w + s)))
}

/** Lokales Datum als „JJJJ-MM-TT“ – für Dateinamen und <input type="date"> */
export function isoDay(at: number | Date): string {
  const d = new Date(at)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Uhrzeit „18:05“ */
export function formatClock(at: number): string {
  return new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
}

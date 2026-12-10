// Minimaler PDF-Schreiber (nur Text, Helvetica) – ohne Bibliothek, funktioniert offline.
// Zeichen werden auf WinAnsi (Latin-1 + Windows-1252) abgebildet; Unbekanntes wird zu „?“.

export interface PdfLine {
  /** Spalten: Text ab x-Position (pt, vom linken Rand). Eine Spalte = normale Zeile. */
  cols: { text: string; x?: number }[]
  size?: number
  bold?: boolean
  /** Zusätzlicher Abstand davor (pt) */
  gapBefore?: number
  /** Graue Schrift */
  muted?: boolean
}

const PAGE_W = 595
const PAGE_H = 842
const MARGIN = 48
const MAX_W = PAGE_W - 2 * MARGIN

const WIN_ANSI_EXTRA: Record<string, number> = { '–': 0x96, '—': 0x97, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '€': 0x80, '…': 0x85 }
const REPLACEMENTS: Record<string, string> = { '−': '-', '→': '->', '✏️': '', '📝': '', '⭐': '*', '★': '*', ' ': ' ', ' ': ' ' }

/** Text → Latin-1-String, den PDF-Strings direkt verwenden können */
export function toWinAnsi(text: string): string {
  let out = ''
  // Emojis und Variantenselektoren (z. B. ✏️ 📝) haben in Helvetica kein Zeichen
  for (const ch of text.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]|\u{FE0F}/gu, '')) {
    const r = REPLACEMENTS[ch] ?? ch
    for (const c of r) {
      const code = c.codePointAt(0)!
      if (code >= 32 && code <= 126) out += c
      else if (code >= 0xa0 && code <= 0xff) out += c
      else if (WIN_ANSI_EXTRA[c] != null) out += String.fromCharCode(WIN_ANSI_EXTRA[c]!)
      else if (c === '\n' || c === '\t') out += ' '
      else if (code > 126) out += '?'
    }
  }
  return out
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')

/** Grobe Zeichenbreite von Helvetica (≈ 0,52 em) für den Zeilenumbruch */
const charsPerLine = (size: number, width: number) => Math.max(10, Math.floor(width / (size * 0.52)))

function wrap(text: string, max: number): string[] {
  if (text.length <= max) return [text]
  const words = text.split(' ')
  const lines: string[] = []
  let cur = ''
  for (const w of words) {
    if (!cur) cur = w
    else if ((cur + ' ' + w).length <= max) cur += ' ' + w
    else {
      lines.push(cur)
      cur = w
    }
  }
  if (cur) lines.push(cur)
  // sehr lange Wörter hart trennen
  return lines.flatMap((l) => (l.length > max ? (l.match(new RegExp(`.{1,${max}}`, 'g')) ?? [l]) : [l]))
}

/** Erzeugt ein PDF (A4, Hochformat) aus Textzeilen mit automatischem Seitenumbruch. */
export function buildPdf(lines: PdfLine[], title = 'SzaneGym'): Uint8Array {
  // 1) Zeilen auf Seiten verteilen
  const pages: string[][] = [[]]
  let y = PAGE_H - MARGIN
  for (const line of lines) {
    const size = line.size ?? 10
    const lead = size * 1.4
    // lange Einzelspalten umbrechen
    const single = line.cols.length === 1 ? wrap(toWinAnsi(line.cols[0]!.text), charsPerLine(size, MAX_W - (line.cols[0]!.x ?? 0))) : null
    const rows = single ? single.map((t) => [{ text: t, x: line.cols[0]!.x ?? 0 }]) : [line.cols.map((c) => ({ text: toWinAnsi(c.text), x: c.x ?? 0 }))]
    for (const [i, row] of rows.entries()) {
      const need = lead + (i === 0 ? (line.gapBefore ?? 0) : 0)
      if (y - need < MARGIN) {
        pages.push([])
        y = PAGE_H - MARGIN
      } else if (i === 0 && line.gapBefore) {
        y -= line.gapBefore
      }
      y -= lead
      const ops = pages[pages.length - 1]!
      const gray = line.muted ? '0.45 g' : '0 g'
      for (const c of row) {
        if (!c.text) continue
        ops.push(`BT ${gray} /${line.bold ? 'F2' : 'F1'} ${size} Tf ${MARGIN + c.x} ${y.toFixed(2)} Td (${esc(c.text)}) Tj ET`)
      }
    }
  }

  // 2) Objekte schreiben
  const objs: string[] = []
  const pageCount = pages.length
  // 1 Catalog, 2 Pages, 3 F1, 4 F2, 5 Info, dann Seite/Inhalt-Paare
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>'
  const kids = pages.map((_, i) => `${6 + i * 2} 0 R`).join(' ')
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
  objs[5] = `<< /Title (${esc(toWinAnsi(title))}) /Producer (SzaneGym) >>`
  pages.forEach((ops, i) => {
    const content = ops.join('\n')
    objs[6 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`
    objs[7 + i * 2] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`
  })

  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = out.length
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`
  }
  const xref = out.length
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`
  for (let i = 1; i < objs.length; i++) out += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`

  const bytes = new Uint8Array(out.length)
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff
  return bytes
}

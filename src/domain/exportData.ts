// Export für CSV und PDF – reine Formatierung, die Daten kommen aus db/exportData.ts
import { formatNumber } from '@/lib/format'
import type { PdfLine } from './pdf'
import type { PlanFile } from './shareFormat'

export interface ExportSet {
  type: 'warmup' | 'working' | 'drop'
  /** kg (bei Körpergewicht Zusatz/Unterstützung) */
  weight?: number
  reps?: number
  rir?: number
}

export interface ExportExercise {
  name: string
  /** reps = Körpergewicht, time = Sekunden */
  kind: 'weight' | 'bodyweight' | 'time'
  note?: string
  sets: ExportSet[]
}

export interface ExportWorkout {
  startedAt: number
  durationMin: number
  name: string
  rating?: number
  ratingNote?: string
  notes?: string
  exercises: ExportExercise[]
}

const SET_LABEL = { warmup: 'Aufwärmen', working: 'Arbeitssatz', drop: 'Dropsatz' } as const

const dateIso = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const dateDe = (ms: number) => new Date(ms).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

/** Wert für eine CSV-Zelle (Semikolon-getrennt, Excel-Deutsch) */
function cell(v: string | number | undefined): string {
  if (v == null) return ''
  const s = typeof v === 'number' ? String(v).replace('.', ',') : v
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/**
 * CSV: eine Zeile pro Satz. Semikolon als Trennzeichen und Dezimalkomma, damit Excel/Numbers in Deutsch es direkt öffnen.
 * Beginnt mit BOM, damit Umlaute stimmen. Gewichte immer in kg.
 */
export function workoutsToCsv(workouts: ExportWorkout[]): string {
  const header = ['Datum', 'Training', 'Dauer (min)', 'Bewertung', 'Begründung', 'Training-Notiz', 'Übung', 'Übungs-Notiz', 'Satz', 'Art', 'Gewicht (kg)', 'Wiederholungen / Sekunden', 'RIR']
  const rows: string[] = [header.join(';')]
  for (const w of workouts) {
    for (const ex of w.exercises) {
      let no = 0
      for (const s of ex.sets) {
        const label = s.type === 'warmup' ? 'W' : String(++no)
        rows.push(
          [
            dateIso(w.startedAt),
            w.name,
            w.durationMin,
            w.rating,
            w.ratingNote,
            w.notes,
            ex.name,
            ex.note,
            label,
            SET_LABEL[s.type],
            ex.kind === 'time' ? undefined : s.weight,
            s.reps,
            s.rir,
          ]
            .map(cell)
            .join(';'),
        )
      }
    }
  }
  return '﻿' + rows.join('\r\n') + '\r\n'
}

const stars = (n: number) => `${n}/5 Sterne`

const kg = (n: number) => formatNumber(Math.round(n * 10) / 10)

function setText(kind: ExportExercise['kind'], s: ExportSet): string {
  const reps = s.reps ?? 0
  if (kind === 'time') return `${reps} s`
  const w = s.weight ?? 0
  const load = kind === 'bodyweight' ? (w === 0 ? 'KG' : `KG ${w > 0 ? '+' : '-'}${kg(Math.abs(w))} kg`) : `${kg(w)} kg`
  return `${load} x ${reps}${s.rir != null ? `  (RIR ${s.rir})` : ''}`
}

/** PDF-Zeilen für einen Trainingsbericht */
export function workoutsToPdfLines(workouts: ExportWorkout[], opts: { title: string; owner?: string }): PdfLine[] {
  const lines: PdfLine[] = [
    { cols: [{ text: opts.title }], size: 20, bold: true },
    { cols: [{ text: `${opts.owner ? opts.owner + ' · ' : ''}${workouts.length} ${workouts.length === 1 ? 'Training' : 'Trainings'} · erstellt am ${new Date().toLocaleDateString('de-DE')}` }], size: 10, muted: true },
  ]
  for (const w of workouts) {
    lines.push({ cols: [{ text: `${w.name} – ${dateDe(w.startedAt)}` }], size: 14, bold: true, gapBefore: 18 })
    const meta = [`${w.durationMin} min`, w.rating ? stars(w.rating) : undefined].filter(Boolean).join(' · ')
    lines.push({ cols: [{ text: meta }], size: 10, muted: true })
    if (w.ratingNote) lines.push({ cols: [{ text: `Bewertung: ${w.ratingNote}` }], size: 10 })
    if (w.notes) lines.push({ cols: [{ text: `Notiz: ${w.notes}` }], size: 10 })
    for (const ex of w.exercises) {
      lines.push({ cols: [{ text: ex.name }], size: 11, bold: true, gapBefore: 6 })
      if (ex.note) lines.push({ cols: [{ text: `Notiz: ${ex.note}`, x: 8 }], size: 9, muted: true })
      let no = 0
      for (const s of ex.sets) {
        const label = s.type === 'warmup' ? 'W' : String(++no)
        lines.push({ cols: [{ text: label, x: 8 }, { text: setText(ex.kind, s), x: 30 }], size: 10 })
      }
    }
  }
  return lines
}

export function exportFileName(kind: 'csv' | 'pdf', label = 'trainings'): string {
  return `szanegym-${label}-${dateIso(Date.now())}.${kind}`
}

/** PDF-Zeilen für einen Trainingsplan (aus der Teilen-Datei, also mit oder ohne Gewichte) */
export function planToPdfLines(file: PlanFile): PdfLine[] {
  const names = new Map(file.exercises.map((e) => [e.key, e.name]))
  const rest = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  const lines: PdfLine[] = [
    { cols: [{ text: file.plan.name }], size: 20, bold: true },
    { cols: [{ text: `${file.author ? 'von ' + file.author + ' · ' : ''}${file.plan.days.length} ${file.plan.days.length === 1 ? 'Trainingstag' : 'Trainingstage'}` }], size: 10, muted: true },
  ]
  for (const day of file.plan.days) {
    lines.push({ cols: [{ text: day.name }], size: 14, bold: true, gapBefore: 18 })
    if (day.exercises.length === 0) lines.push({ cols: [{ text: 'Noch keine Übungen' }], size: 10, muted: true })
    day.exercises.forEach((e, i) => {
      const name = names.get(e.exerciseKey) ?? e.exerciseKey
      const reps = e.repMin === e.repMax ? String(e.repMin) : `${e.repMin}-${e.repMax}`
      lines.push({ cols: [{ text: `${i + 1}.`, x: 0 }, { text: name, x: 18 }, { text: `${e.sets} x ${reps}`, x: 300 }, { text: e.weight != null ? `${kg(e.weight)} kg` : '', x: 370 }, { text: `Pause ${rest(e.restSeconds)}`, x: 440 }], size: 10, bold: false, gapBefore: 4 })
      const extra: string[] = []
      if (e.warmupSets) extra.push(`${e.warmupSets} Aufwärmsätze`)
      extra.push(`Ziel: ${e.targetRir} Wdh. in Reserve`)
      if (e.setPlans?.length) extra.push('Sätze: ' + e.setPlans.map((s) => `${s.repMin === s.repMax ? s.repMin : `${s.repMin}-${s.repMax}`}${s.weight != null ? ` @ ${kg(s.weight)} kg` : ''}`).join(' / '))
      if (e.notes) extra.push(`Notiz: ${e.notes}`)
      lines.push({ cols: [{ text: extra.join(' · '), x: 18 }], size: 8.5, muted: true })
    })
  }
  lines.push({ cols: [{ text: 'Erstellt mit SzaneGym' }], size: 9, muted: true, gapBefore: 20 })
  return lines
}

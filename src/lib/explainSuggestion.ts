import type { SuggestionReason, SuggestionType } from '@/db/types'
import type { LoadKind } from '@/domain/load'
import { formatLoad, formatNumber, kgToDisplay } from './format'

const RULE = 'alle geplanten Arbeitssätze erreichen das Wiederholungsmaximum, ohne dass du das Gewicht zwischendurch senken musstest'

/** Erklärt in einfachen Worten, warum die App diesen Vorschlag macht (Absätze). */
export function explainSuggestion(
  type: SuggestionType,
  r: SuggestionReason | undefined,
  kind: LoadKind,
  unit: 'kg' | 'lbs',
  next?: number,
): string[] {
  if (!r) {
    return ['Du hast den Vorschlag angepasst bzw. verworfen. Die App bleibt beim bisherigen Gewicht und rechnet mit deinen letzten Wiederholungen weiter.']
  }
  const time = kind === 'time'
  const noun = time ? 'Sekunden' : 'Wiederholungen'
  const load = time ? '' : formatLoad(kind, r.weight, unit)
  const at = load ? ` bei ${load}` : ''
  const reps = r.reps.join(' · ')
  const n = r.reps.length
  const range = `${r.repMin}–${r.repMax}`
  const stepText = `${formatNumber(Math.round(kgToDisplay(r.step, unit) * 100) / 100)} ${unit}`

  if (type === 'weight_up') {
    return [
      `Letztes Mal${at}: ${reps}. Damit haben ${r.atMax} von ${n} Sätzen das Maximum von ${r.repMax} ${noun} erreicht.`,
      `Die Regel – ${RULE} – ist erfüllt. Darum ist es Zeit für mehr Gewicht (${r.machine ? 'nächste Stufe des Geräts' : `+${stepText}`}${next != null && !time ? ` → ${formatLoad(kind, next, unit)}` : ''}).`,
      ...(r.veryEasy ? ['Du hattest in allen Sätzen noch mindestens 3 Wiederholungen Reserve – deshalb ist der Schritt doppelt so groß' + (r.machine ? ' (zwei Stufen des Geräts).' : '.')] : []),
      'Das Wiederholungsziel ist niedriger als zuletzt, weil das neue Gewicht schwerer ist. Die App rechnet es aus deiner letzten Leistung (geschätztes 1RM) um.',
    ]
  }
  if (type === 'reps_up') {
    if (r.otherRange && r.atMax === n && !r.noWeightStep) {
      return [
        `Letztes Mal${at}: ${reps} – an einem Trainingstag mit ${range} ${noun}.`,
        'Heute sind mehr Wiederholungen geplant. Mit noch mehr Gewicht würdest du sie voraussichtlich nicht schaffen, deshalb bleibt das Gewicht gleich.',
      ]
    }
    if (r.noWeightStep) {
      return [
        `Letztes Mal${at}: ${reps}.`,
        'Bei dieser Übung gibt es kein Gewicht zum Steigern (reines Körpergewicht bzw. kein Gewichtsschritt eingestellt). Deshalb steigerst du die ' + noun + ': pro Satz eine mehr als beim letzten Mal – bei Reserve (RIR 1–3) entsprechend mehr: 1 RIR = +1, 2 RIR = +2, 3 RIR = +3.',
      ]
    }
    if (r.atMax === n) {
      return [
        `Letztes Mal${at}: ${reps}. Das Maximum von ${r.repMax} ${noun} ist damit erreicht, aber nicht alle geplanten Arbeitssätze waren mit diesem Gewicht.`,
        `Regel für mehr Gewicht: ${RULE}. Ziel ist deshalb, jetzt alle Sätze mit diesem Gewicht zu schaffen.`,
      ]
    }
    return [
      `Letztes Mal${at}: ${reps}. Alle Sätze liegen im Zielbereich (${range}), aber das Maximum von ${r.repMax} haben erst ${r.atMax} von ${n} Sätzen erreicht.`,
      `Regel für mehr Gewicht: ${RULE}. Sie ist noch nicht erfüllt.`,
      'Erst Wiederholungen aufbauen, dann Gewicht: Ziel ist pro Satz eine Wiederholung mehr als zuletzt.',
      'RIR-Regel: Hattest du zuletzt noch Reserve (RIR 1–3), ist das Ziel so viele Wiederholungen mehr, wie du noch übrig hattest – 1 RIR = +1, 2 RIR = +2, 3 RIR = +3 (höchstens bis zum Maximum). Hast du das Maximum schon übertroffen, bleibt dein Wert vom letzten Mal das Ziel.',
    ]
  }
  if (type === 'weight_down') {
    return [
      `Bei ${load} bist du in zwei Trainings hintereinander unter dem Minimum von ${r.repMin} ${noun} geblieben, zuletzt in jedem Satz (${reps}).`,
      `Das Gewicht ist aktuell zu hoch – darum der Vorschlag${next != null ? `: ${formatLoad(kind, next, unit)}` : ''}. Wenn du dich müde oder angeschlagen fühlst, kann auch Erholung helfen; achte außerdem auf saubere Technik.`,
    ]
  }
  // hold
  return [
    `Letztes Mal${at}: ${reps}. Mindestens ein Satz lag unter dem Minimum von ${r.repMin} ${noun}.`,
    `Deshalb bleibt das Gewicht gleich. Ziel: mindestens ${r.repMin} ${noun} pro Satz. Weniger Gewicht schlägt die App erst vor, wenn du das Minimum wiederholt in keinem Satz mehr schaffst.`,
  ]
}

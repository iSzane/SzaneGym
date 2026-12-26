import { ArrowDown, ArrowUp, Minus, Target, X } from 'lucide-react'
import type { Settings, WorkoutExercise } from '@/db/types'
import { acceptSuggestion, dismissSuggestion } from '@/db/workouts'
import type { LoadKind } from '@/domain/load'
import { formatLoad } from '@/lib/format'
import { SuggestionInfo } from './SuggestionInfo'

/** Blaue Leiste über den Sätzen: Vorschlag zum Gewicht (annehmen/verwerfen) oder ein kurzer Hinweis */
export function SuggestionBar({ we, name, kind, unit, trainedBefore }: { we: WorkoutExercise; name: string; kind: LoadKind; unit: Settings['unit']; trainedBefore: boolean }) {
  const showBanner = we.suggestionType === 'weight_up' || we.suggestionType === 'weight_down'
  const up = we.suggestionType === 'weight_up'
  // Hinweis in der blauen Leiste, wenn es keinen Gewichtsvorschlag gibt
  const repsHint = kind === 'time' ? 'Zeit steigern' : 'Wdh. steigern'
  const barText = showBanner
    ? null
    : !trainedBefore
      ? we.estimatedStart
        ? 'Startgewicht geschätzt – taste dich heran'
        : kind === 'weight'
          ? 'Erstes Mal – taste dich ans Arbeitsgewicht heran'
          : 'Erstes Mal – schau, was geht'
      : we.suggestionType === 'reps_up'
        ? repsHint
        : we.suggestionType === 'hold'
          ? 'Gewicht halten'
          : null
  // Bei Körpergewicht heißt „Gewicht erhöhen“ je nach Vorzeichen: weniger Unterstützung bzw. mehr Zusatzgewicht
  const changeText =
    kind === 'bodyweight'
      ? up
        ? (we.suggestionWeight ?? 0) <= 0
          ? 'Weniger Unterstützung'
          : 'Mehr Zusatzgewicht'
        : (we.previousWeight ?? 0) <= 0
          ? 'Mehr Unterstützung'
          : 'Weniger Zusatzgewicht'
      : `Gewicht ${up ? 'erhöhen' : 'senken'}`
  if (!showBanner && !barText) return null
  return (
    <div className="flex items-center gap-2.5 rounded-2xl border border-suggest/35 bg-suggest/12 px-3 py-2">
      {we.suggestionType === 'weight_down' ? (
        <ArrowDown className="size-5 shrink-0 text-suggest" strokeWidth={2.5} />
      ) : we.suggestionType === 'hold' ? (
        <Minus className="size-5 shrink-0 text-suggest" strokeWidth={2.5} />
      ) : we.suggestionType ? (
        <ArrowUp className="size-5 shrink-0 text-suggest" strokeWidth={2.5} />
      ) : (
        <Target className="size-5 shrink-0 text-suggest" strokeWidth={2.5} />
      )}
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold text-blue-300">
          {showBanner
            ? we.suggestionAccepted === false
              ? `Bei ${formatLoad(kind, we.previousWeight, unit)} bleiben`
              : `${changeText}: ${formatLoad(kind, we.suggestionWeight, unit)}`
            : barText}
        </div>
        {we.suggestionType === 'weight_down' && <div className="truncate text-[11px] text-muted">Technik/Erholung prüfen</div>}
      </div>
      {we.suggestionType && (trainedBefore || showBanner) && (
        <SuggestionInfo
          name={name}
          type={we.suggestionType}
          reason={we.suggestionReason}
          kind={kind}
          unit={unit}
          next={showBanner ? we.suggestionWeight : undefined}
        />
      )}
      {showBanner &&
        (we.suggestionAccepted === false ? (
          <button onClick={() => void acceptSuggestion(we.id)} className="tap-44 rounded-lg bg-suggest px-2.5 py-1.5 text-xs font-bold text-bg">
            Übernehmen
          </button>
        ) : (
          <button
            onClick={() => void dismissSuggestion(we.id)}
            className="tap-44 flex size-8 items-center justify-center rounded-lg text-muted"
            aria-label="Vorschlag verwerfen"
          >
            <X className="size-4" />
          </button>
        ))}
    </div>
  )
}

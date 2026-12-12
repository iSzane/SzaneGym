import {
  Activity,
  BicepsFlexed,
  Bike,
  Crown,
  Dumbbell,
  Flame,
  Footprints,
  Gauge,
  HeartPulse,
  Hourglass,
  Leaf,
  Medal,
  Moon,
  PersonStanding,
  Mountain,
  Repeat,
  Rocket,
  Shield,
  Snowflake,
  Star,
  Swords,
  Target,
  Timer,
  Trophy,
  Weight,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { BackLine, CalvesLine, ChestLine, CoreLine, GlutesLine, LegSideLine, LegsLine, ShouldersLine, UpperBodyLine } from './bodyLineIcons'

/**
 * Symbole für Trainingstage. Körper: Linien-Symbole im lucide-Stil (siehe bodyLineIcons.tsx). Dazu allgemeine Symbole für Stil und Ziel des Tags. Schlüssel nie umbenennen –
 * sie stehen in den Daten und in geteilten Plänen.
 */

type IconComponent = (props: { className?: string }) => ReactNode
const lucide = (Icon: LucideIcon): IconComponent =>
  function LucideDayIcon({ className }) {
    return <Icon className={className} aria-hidden="true" />
  }

export interface DayIconDef {
  key: string
  label: string
  Icon: IconComponent
}

export interface DayIconGroup {
  title: string
  icons: DayIconDef[]
}

export const DAY_ICON_GROUPS: DayIconGroup[] = [
  {
    title: 'Körper',
    icons: [
      { key: 'line_biceps', label: 'Bizeps', Icon: lucide(BicepsFlexed) },
      { key: 'line_chest', label: 'Brust', Icon: ChestLine },
      { key: 'line_back', label: 'Rücken', Icon: BackLine },
      { key: 'line_shoulders', label: 'Schultern', Icon: ShouldersLine },
      { key: 'line_core', label: 'Bauch', Icon: CoreLine },
      { key: 'line_legs', label: 'Beine', Icon: LegsLine },
      { key: 'line_leg', label: 'Bein', Icon: LegSideLine },
      { key: 'line_glutes', label: 'Po', Icon: GlutesLine },
      { key: 'line_calves', label: 'Waden', Icon: CalvesLine },
      { key: 'line_upper', label: 'Oberkörper', Icon: UpperBodyLine },
      { key: 'line_full', label: 'Ganzkörper', Icon: lucide(PersonStanding) },
    ],
  },
  {
    title: 'Stil & Ziel',
    icons: [
      { key: 'strength', label: 'Kraft', Icon: lucide(Dumbbell) },
      { key: 'heavy', label: 'Schwer', Icon: lucide(Weight) },
      { key: 'pump', label: 'Pump', Icon: lucide(BicepsFlexed) },
      { key: 'volume', label: 'Volumen', Icon: lucide(Repeat) },
      { key: 'intense', label: 'Intensiv', Icon: lucide(Flame) },
      { key: 'power', label: 'Power', Icon: lucide(Zap) },
      { key: 'tempo', label: 'Tempo', Icon: lucide(Gauge) },
      { key: 'focus', label: 'Fokus', Icon: lucide(Target) },
      { key: 'short', label: 'Kurz', Icon: lucide(Timer) },
      { key: 'endurance', label: 'Ausdauer', Icon: lucide(Hourglass) },
      { key: 'cardio', label: 'Cardio', Icon: lucide(HeartPulse) },
      { key: 'conditioning', label: 'Kondition', Icon: lucide(Activity) },
      { key: 'run', label: 'Laufen', Icon: lucide(Footprints) },
      { key: 'bike', label: 'Rad', Icon: lucide(Bike) },
      { key: 'mobility', label: 'Mobilität', Icon: lucide(Leaf) },
      { key: 'recovery', label: 'Erholung', Icon: lucide(Moon) },
      { key: 'deload', label: 'Deload', Icon: lucide(Snowflake) },
      { key: 'challenge', label: 'Challenge', Icon: lucide(Mountain) },
      { key: 'record', label: 'Rekord', Icon: lucide(Trophy) },
      { key: 'medal', label: 'Medaille', Icon: lucide(Medal) },
      { key: 'king', label: 'King', Icon: lucide(Crown) },
      { key: 'favorite', label: 'Favorit', Icon: lucide(Star) },
      { key: 'boost', label: 'Boost', Icon: lucide(Rocket) },
      { key: 'battle', label: 'Kampf', Icon: lucide(Swords) },
      { key: 'stability', label: 'Stabilität', Icon: lucide(Shield) },
    ],
  },
]

export const DAY_ICONS: DayIconDef[] = DAY_ICON_GROUPS.flatMap((g) => g.icons)
const BY_KEY = new Map(DAY_ICONS.map((i) => [i.key, i]))

// Schlüssel der früheren Muskelkarten-Symbole (nur kurz in 0.36-Testversionen) → passendes Körper-Symbol
const LEGACY: Record<string, string> = {
  full_body: 'line_full',
  upper_body: 'line_upper',
  lower_body: 'line_legs',
  push: 'line_chest',
  pull: 'line_back',
  chest: 'line_chest',
  back: 'line_back',
  shoulders: 'line_shoulders',
  arms: 'line_biceps',
  triceps: 'line_biceps',
  core: 'line_core',
  legs: 'line_legs',
  hamstrings: 'line_legs',
  glutes: 'line_glutes',
  calves: 'line_calves',
}

export function dayIconDef(key: string | undefined): DayIconDef | undefined {
  return key ? BY_KEY.get(LEGACY[key] ?? key) : undefined
}

/** Symbol eines Trainingstags; unbekannter oder fehlender Schlüssel → nichts */
export function DayIcon({ icon, className }: { icon: string | undefined; className?: string }) {
  const def = dayIconDef(icon)
  return def ? <def.Icon className={className} /> : null
}

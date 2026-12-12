import { CalendarDays, ClipboardList, DatabaseBackup, Dumbbell, History, PartyPopper, Sparkles, TrendingUp, Zap } from 'lucide-react'
import type { ComponentType } from 'react'
import { MuscleIcon } from '@/components/MuscleIcon'

export interface TutorialStep {
  /** Seite, die während des Schritts im Hintergrund zu sehen ist */
  path: string
  icon: ComponentType<{ className?: string }>
  title: string
  /** Kurze Punkte – lieber wenige, die man im Vorbeigehen liest */
  points: string[]
}

/** Rundgang durch die App: eine Station pro Bereich, Reihenfolge wie die Tab-Leiste */
export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    path: '/',
    icon: Sparkles,
    title: 'Willkommen bei SzaneGym',
    points: [
      'Dein Trainingsplan, das Training im Gym und dein Fortschritt – alles in einer App.',
      'Die App rechnet dir nach jedem Training aus, wann mehr Gewicht dran ist.',
      'Alles bleibt offline auf deinem Handy, ganz ohne Konto.',
      'Der Rundgang dauert eine Minute. Du kannst ihn jederzeit überspringen.',
    ],
  },
  {
    path: '/',
    icon: Dumbbell,
    title: 'Training',
    points: [
      'Hier startest du. Die App schlägt den nächsten Trainingstag deines Plans vor.',
      'Anderen Tag gewünscht? Einfach in der Tagesauswahl antippen.',
      'Die Liste zeigt jede Übung mit Sätzen, Wiederholungen und Gewicht fürs heutige Training.',
      'Oben siehst du deine Woche – antippen öffnet den ganzen Monat.',
    ],
  },
  {
    path: '/',
    icon: Zap,
    title: 'Im Gym',
    points: [
      '„Training starten“ öffnet den Gym-Modus: eine Übung nach der anderen.',
      'Gewicht und Wiederholungen eintragen, Häkchen setzen – fertig ist der Satz.',
      'Über ⋮ an der Übung: tauschen, überspringen, Sätze oder Aufwärmsätze hinzufügen, Notiz und Sitzhöhe.',
      'Beim ersten Mal tastest du dich ans Gewicht heran – ab dann schlägt die App es vor.',
    ],
  },
  {
    path: '/',
    icon: TrendingUp,
    title: 'Automatische Steigerung',
    points: [
      'Jede Übung hat einen Bereich, z. B. 8–12 Wiederholungen.',
      'Schaffst du das obere Ende, gibt es beim nächsten Mal mehr Gewicht – sonst erst mehr Wiederholungen.',
      'Schaffst du zweimal hintereinander nicht das untere Ende, geht das Gewicht etwas zurück.',
      'Bei Geräten springt die App genau auf die nächste echte Stufe.',
    ],
  },
  {
    path: '/plans',
    icon: ClipboardList,
    title: 'Pläne',
    points: [
      'Ein fertiger Plan ist schon angelegt. Weitere gibt es unter den Vorlagen.',
      'Tage und Übungen antippen zum Anpassen: Sätze, Wiederholungen, Pause, Gewicht.',
      '„Teilen“ macht aus dem Plan einen Code für WhatsApp – so trainiert ein Freund denselben Plan.',
      'Unter „Geräte“ trägst du die echten Gewichtsstufen deiner Maschinen ein.',
    ],
  },
  {
    path: '/history',
    icon: History,
    title: 'Historie',
    points: [
      'Jedes Training landet hier, nach Monaten sortiert.',
      'Antippen öffnet es: Sätze korrigieren, vergessene nachtragen, eine Notiz schreiben.',
    ],
  },
  {
    path: '/muscles',
    icon: MuscleIcon,
    title: 'Muskeln',
    points: [
      'Die Karte zeigt, wie viele harte Sätze jeder Muskel pro Woche bekommt – Ziel sind 6–12.',
      'Muskel antippen zeigt Details. Darunter steht, wo dein Plan zu wenig Sätze hat.',
    ],
  },
  {
    path: '/progress',
    icon: CalendarDays,
    title: 'Fortschritt',
    points: [
      'Kalender, Kurven pro Übung, Rekorde und Kennzahlen deiner Trainings.',
      'Unter „Körper“ trägst du dein Gewicht ein und siehst den Verlauf.',
    ],
  },
  {
    path: '/settings',
    icon: DatabaseBackup,
    title: 'Einstellungen & Backup',
    points: [
      'Oben rechts das Zahnrad: Name, Einheit, Pausentimer und mehr.',
      'Wichtig: Deine Daten liegen nur auf diesem Handy. Sichere sie regelmäßig mit „Backup erstellen“ – die App erinnert dich daran.',
      'Diesen Rundgang findest du hier jederzeit wieder.',
    ],
  },
  {
    path: '/',
    icon: PartyPopper,
    title: 'Los geht’s!',
    points: ['Wähle deinen Trainingstag und tippe auf „Training starten“. Viel Spaß im Gym!'],
  },
]

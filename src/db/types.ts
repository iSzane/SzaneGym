// Datenmodell – siehe KONZEPT.md Kap. 7.
// Gewichte werden intern immer in kg gespeichert.

export const MUSCLES = [
  'chest',
  'lats',
  'upper_back',
  'lower_back',
  'front_delts',
  'side_delts',
  'rear_delts',
  'biceps',
  'triceps',
  'forearms',
  'quads',
  'hamstrings',
  'glutes',
  'adductors',
  'calves',
  'abs',
] as const
export type Muscle = (typeof MUSCLES)[number]

export const EQUIPMENT = ['barbell', 'dumbbell', 'ez_bar', 'machine', 'cable', 'smith', 'bodyweight'] as const
export type Equipment = (typeof EQUIPMENT)[number]

export type ExerciseCategory = 'compound' | 'isolation'
export type ExerciseType = 'weight_reps' | 'reps' | 'time'

export interface Exercise {
  id: string
  /** Stabiler Schlüssel – wird beim Teilen von Plänen zur Zuordnung genutzt */
  key: string
  name: string
  primaryMuscle: Muscle
  secondaryMuscles: Muscle[]
  equipment: Equipment
  category: ExerciseCategory
  type: ExerciseType
  /** ⭐ Empfohlen: gute Studienlage / Belastung in gedehnter Position */
  isRecommended: boolean
  isCustom: boolean
  /** Kurzer Ausführungshinweis */
  cue: string
  defaultWeightStep: number
  archivedAt?: number
}


export interface Plan {
  id: string
  name: string
  author?: string
  importedFrom?: string
  importedAt?: number
  createdAt: number
  updatedAt: number
  archivedAt?: number
}

export interface PlanDay {
  id: string
  planId: string
  name: string
  /** Eigenes Kürzel für Kalender/Wochenanzeige (z. B. „OK“) – leer = automatisch aus dem Namen */
  shortLabel?: string
  /** Schriftfarbe des Kürzels (Hex, z. B. #60a5fa) – leer = Standard-Grün */
  labelColor?: string
  /** Symbol für den Fokus des Tags (Schlüssel aus dem Symbolkatalog, z. B. „push“) */
  icon?: string
  orderIndex: number
}

/**
 * Übung an einem Trainingstag. Sätze, Wdh.-Bereich, Pause und Aufwärmsätze gelten nur für diesen Tag.
 * Gewicht, Gewichtsschritt und Gerät gehören zur Übung: updatePlanExercise überträgt sie auf alle Tage.
 */
export interface PlanExercise {
  id: string
  planDayId: string
  exerciseId: string
  orderIndex: number
  supersetGroup?: number
  sets: number
  repMin: number
  repMax: number
  targetRir: number
  restSeconds: number
  /**
   * Gewicht fürs nächste Training in kg (bei Körpergewicht Zusatz + bzw. Unterstützung −).
   * Wächst nach jedem Training der Übung mit, egal an welchem Trainingstag; von Hand geändert gilt es fürs nächste Training (siehe startWeightSetAt).
   */
  startWeight?: number
  /** Zeitpunkt, an dem das Gewicht von Hand eingestellt wurde – neuer als das letzte Training = gilt fürs nächste */
  startWeightSetAt?: number
  weightStep: number
  notes: string
  /** Aufwärmsätze, die beim Trainingsstart automatisch vor die Arbeitssätze kommen */
  warmupSets?: number
  /** Einzelne Vorgaben je Arbeitssatz (Länge = sets). Fehlt das Gewicht, gilt der automatische Vorschlag. */
  setPlans?: SetPlan[]
  /** Gerät aus dem Gerätekatalog – die Gewichtsstufen des Geräts bestimmen die Steigerung */
  machineId?: string
}

/** Gerät (z. B. Hammer Strength Chest Press) mit den real einstellbaren Gewichten */
export interface Machine {
  id: string
  /** Schlüssel im Online-Katalog – eigene Geräte haben keinen */
  catalogKey?: string
  name: string
  brand: string
  series?: string
  kind: 'selectorized' | 'plate_loaded' | 'other'
  /** Passende Übungen aus dem Übungskatalog (Schlüssel) */
  exerciseKeys: string[]
  /** Einstellbare Gewichte in kg, aufsteigend – leer = noch nicht erfasst */
  weights: number[]
  /** Zusatzgewichte am Stapel (Stifte, z. B. 2,5 + 2,5): ergeben Zwischenstufen zwischen den Platten */
  addOns?: number[]
  /** Eigengewicht des Geräts (Schlitten, Stange) in kg – nur zur Info beim Gerät, wird nirgends mitgerechnet */
  baseWeight?: number
  /** Gewichtsstufen aus dem Katalog sind geprüft (am Gerät abgelesen); fällt weg, sobald du sie änderst */
  certified?: boolean
  notes?: string
  /** Eingestellte Sitzhöhe bzw. Sitzposition (frei, z. B. „4“ oder „Stufe 3 + Rückenlehne 2“) */
  seatHeight?: string
  updatedAt: number
}

/** Ausdauereinheit (Laufen, Rad …) – nur wenn das Feature in den Einstellungen aktiv ist */
export interface CardioSession {
  id: string
  /** Beginn (Zeitstempel) */
  date: number
  type: 'run' | 'bike' | 'walk' | 'row' | 'swim' | 'other'
  minutes: number
  intensity: 'easy' | 'moderate' | 'hard'
  avgHr?: number
  /** Anstrengung 1–10 */
  rpe?: number
  distanceKm?: number
  notes?: string
  createdAt: number
}

export interface SetPlan {
  repMin: number
  repMax: number
  /** Fest vorgegebenes Gewicht in kg (bei Körpergewicht Zusatz/Unterstützung) */
  weight?: number
}

export interface Workout {
  id: string
  planDayId?: string
  name: string
  startedAt: number
  /** undefined = Training läuft noch */
  endedAt?: number
  /** Eigene Notiz zum Training */
  notes: string
  /** Bewertung am Ende: 1 (schlecht) bis 5 (sehr gut) */
  rating?: number
  /** Optionale Begründung der Bewertung */
  ratingNote?: string
  /** Geplante Sätze beim Beenden (inkl. nicht gemachter) – für „x/y Sets“ in der Historie; fehlt bei älteren Trainings */
  plannedSets?: number
}

/** Woraus ein Vorschlag entstanden ist – für die „Warum?“-Erklärung */
export interface SuggestionReason {
  /** Maßgebliches Gewicht des letzten Trainings (kg) */
  weight: number
  /** Wiederholungen der Sätze mit diesem Gewicht */
  reps: number[]
  repMin: number
  repMax: number
  /** Gewichtsschritt (kg) */
  step: number
  /** Sätze, die das Wdh.-Maximum erreicht haben */
  atMax: number
  /** Sehr viel Reserve in allen Sätzen (RIR 3+): doppelter Gewichtsschritt */
  veryEasy?: boolean
  /** Kein Gewicht zum Steigern (reines Körpergewicht bzw. Schritt 0) */
  noWeightStep?: boolean
  /** Das letzte Training war an einem Trainingstag mit anderem Wdh.-Bereich (repMin/repMax sind dessen Bereich) */
  otherRange?: boolean
  /** Die Steigerung folgt den Gewichtsstufen eines Geräts */
  machine?: boolean
}

export type SuggestionType = 'weight_up' | 'reps_up' | 'weight_down' | 'hold'

export interface WorkoutExercise {
  id: string
  workoutId: string
  exerciseId: string
  planExerciseId?: string
  orderIndex: number
  supersetGroup?: number
  /** Hinweis aus dem Plan */
  notes: string
  /** Eigene Notiz zur Übung in diesem Training (z. B. „Schulter zwickt“) */
  note?: string
  suggestionType?: SuggestionType
  suggestionAccepted?: boolean
  /** Ursprünglicher Vorschlag (für „Übernehmen“ nach „Verwerfen“) */
  suggestionWeight?: number
  suggestionReason?: SuggestionReason
  suggestionReps?: number[]
  /** Gewicht des letzten Trainings dieser Übung */
  previousWeight?: number
  /** Startgewicht wurde aus ähnlichen Übungen geschätzt (Übung noch nie trainiert) */
  estimatedStart?: boolean
  /** Im laufenden Training übersprungen (gilt nur, solange noch kein Satz erledigt ist) */
  skipped?: boolean
  // Momentaufnahme der Plan-Vorgaben – der Verlauf bleibt so auch nach Planänderungen korrekt
  repMin?: number
  repMax?: number
  targetRir?: number
  restSeconds?: number
  weightStep?: number
  /** Gewichtsstufen des Geräts zum Trainingszeitpunkt (Momentaufnahme) */
  weightSteps?: number[]
  /** Gerät der Planübung zum Trainingszeitpunkt */
  machineId?: string
}

export type SetType = 'warmup' | 'working' | 'drop'

export interface WorkoutSet {
  id: string
  workoutExerciseId: string
  orderIndex: number
  setType: SetType
  targetWeight?: number
  targetReps?: number
  /** Gewicht ist im Plan für genau diesen Satz festgelegt – Vorschläge ändern es nicht */
  fixedWeight?: boolean
  actualWeight?: number
  actualReps?: number
  rir?: number
  /** Eingabe in einem noch offenen Satz (Gewicht/Wdh./RIR) – bleibt erhalten, wenn man zu einem anderen Satz wechselt */
  draftWeight?: number
  draftReps?: number
  draftRir?: number
  /** undefined = Satz noch offen */
  completedAt?: number
}

export type RecordType = 'max_weight' | 'e1rm' | 'reps_at_weight'

export interface PersonalRecord {
  id: string
  exerciseId: string
  type: RecordType
  value: number
  workoutSetId: string
  achievedAt: number
}

/** Körperdaten eines Tages – höchstens ein Eintrag pro Tag */
export interface BodyEntry {
  id: string
  /** Tagesbeginn (lokale Zeit, 00:00) */
  date: number
  /** Körpergewicht in kg */
  weight?: number
  /** Körperfett in % */
  bodyFat?: number
  /** Bauchumfang in cm */
  waist?: number
  /** Muskelmasse in kg */
  muscleMass?: number
  createdAt: number
}

export interface Settings {
  unit: 'kg' | 'lbs'
  restCompoundSeconds: number
  restIsolationSeconds: number
  showRir: boolean
  /** Pausentimer nach jedem Satz anzeigen */
  showRestTimer: boolean
  /** Gewicht/Wdh. eintragen per Tastatur, +/−-Buttons oder beidem */
  inputMode: 'keyboard' | 'buttons' | 'both'
  /** RIR-Anzeige wurde einmalig auf „aus“ gestellt (neuer Standard) */
  rirResetDone?: boolean
  userName: string
  /** Profilbild als verkleinertes JPEG (data-URL) */
  avatar?: string
  /** Körpergröße in cm – für den BMI */
  heightCm?: number
  activePlanId?: string
  lastBackupAt?: number
  /** Letzte automatische Sicherung (Android, Dokumente/SzaneGym) */
  lastAutoBackupAt?: number
  /** Fehlermeldung der letzten automatischen Sicherung (leer = ok) */
  autoBackupError?: string
  seedVersion: number
  /** Standardplan wurde beim ersten Start schon angelegt (bzw. es gab schon Pläne) */
  defaultPlanCreated?: boolean
  /** Eigene Sterne: Übungs-ID → true/false (überschreibt die Empfehlung aus dem Katalog) */
  starOverrides?: Record<string, boolean>
  /** Sitzhöhe je Übung (Übungs-ID → Text), wenn kein Gerät zugeordnet ist – siehe seatHeight.ts */
  seatHeights?: Record<string, string>
  /** Empfehlungen (Gewicht/Wdh. fürs nächste Training) anzeigen – Standard: an */
  showSuggestions?: boolean
  /** Ausdauer-Tab anzeigen – Standard: aus */
  showCardio?: boolean
  /** Rundgang durch die App gesehen oder übersprungen (bestehende Nutzer: beim Update automatisch gesetzt) */
  tutorialDone?: boolean
  /** Backup-Erinnerung mit „Später“ weggeklickt – bis zu diesem Zeitpunkt nicht erneut zeigen */
  backupReminderSnoozedUntil?: number
}

export interface SettingRow<K extends keyof Settings = keyof Settings> {
  key: K
  value: Settings[K]
}

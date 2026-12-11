import type { Equipment, Exercise, ExerciseCategory, ExerciseType, Muscle } from '@/db/types'
import { DEFAULT_WEIGHT_STEP } from '@/lib/labels'

/**
 * Kuratierte Startübungen (KONZEPT.md Anhang A).
 * Bei Änderungen SEED_VERSION erhöhen – dann werden die eingebauten Übungen beim nächsten Start aktualisiert.
 * Schlüssel (`key`) NIE ändern: Sie werden in geteilten Plänen zur Zuordnung benutzt.
 */
export const SEED_VERSION = 8

type Def = [
  key: string,
  name: string,
  primary: Muscle,
  secondary: Muscle[],
  equipment: Equipment,
  category: ExerciseCategory,
  recommended: boolean,
  cue: string,
  type?: ExerciseType,
]

const DEFS: Def[] = [
  // Brust
  ['bench_press_barbell', 'Bankdrücken (Langhantel)', 'chest', ['triceps', 'front_delts'], 'barbell', 'compound', true, 'Schulterblätter zusammen, Stange kontrolliert zur unteren Brust.'],
  ['incline_press_dumbbell', 'Schrägbankdrücken (Kurzhantel)', 'chest', ['front_delts', 'triceps'], 'dumbbell', 'compound', true, 'Bank 30°, tief absenken bis zur Dehnung in der Brust.'],
  ['incline_press_barbell', 'Schrägbankdrücken (Langhantel)', 'chest', ['front_delts', 'triceps'], 'barbell', 'compound', false, 'Bank 30°, Stange zur oberen Brust.'],
  ['chest_press_machine', 'Brustpresse (Maschine)', 'chest', ['triceps', 'front_delts'], 'machine', 'compound', true, 'Griffe auf Brusthöhe, volle Dehnung am Umkehrpunkt.'],
  ['smith_incline_press', 'Schrägbankdrücken (Multipresse)', 'chest', ['front_delts', 'triceps'], 'smith', 'compound', false, 'Stabile Variante – gut zum Trainieren nah am Versagen.'],
  ['smith_bench_press', 'Flachbankdrücken (Multipresse)', 'chest', ['front_delts', 'triceps'], 'smith', 'compound', false, 'Bank mittig unter der Stange, Schulterblätter zusammen, Stange zur unteren Brust.'],
  ['incline_press_machine', 'Schrägbankdrücken (Maschine)', 'chest', ['front_delts', 'triceps'], 'machine', 'compound', true, 'Obere Brust – stabile Führung, tief in die Dehnung.'],
  ['cable_fly', 'Kabel-Flys', 'chest', ['front_delts'], 'cable', 'isolation', true, 'Leicht gebeugte Arme, in der Dehnung kurz kontrollieren.'],
  ['pec_deck', 'Butterfly (Maschine)', 'chest', ['front_delts'], 'machine', 'isolation', false, 'Weiter Bewegungsumfang, Schultern unten lassen.'],
  ['dips_chest', 'Dips (Brustfokus)', 'chest', ['triceps', 'front_delts'], 'bodyweight', 'compound', true, 'Oberkörper leicht nach vorne, tief bis zur Dehnung.', 'reps'],
  ['push_up', 'Liegestütz', 'chest', ['triceps', 'front_delts'], 'bodyweight', 'compound', false, 'Körper gerade, Brust bis knapp über den Boden.', 'reps'],

  // Rücken – Latissimus
  ['lat_pulldown', 'Latzug (breit)', 'lats', ['biceps', 'upper_back'], 'cable', 'compound', true, 'Oben volle Dehnung, Ellbogen Richtung Hüfte ziehen.'],
  ['high_row_machine', 'High Row (Maschine)', 'lats', ['upper_back', 'biceps'], 'machine', 'compound', false, 'Brust ans Polster, Ellbogen schräg nach unten-hinten ziehen, oben voll strecken.'],
  ['lat_pulldown_neutral', 'Latzug (eng, neutraler Griff)', 'lats', ['biceps', 'upper_back'], 'cable', 'compound', true, 'Enger Neutralgriff, Brust raus.'],
  ['pull_up', 'Klimmzüge', 'lats', ['biceps', 'upper_back'], 'bodyweight', 'compound', true, 'Aus dem toten Hang, Brust zur Stange.', 'reps'],
  ['cable_pullover', 'Lat-Pullover (Kabel)', 'lats', [], 'cable', 'isolation', false, 'Arme fast gestreckt, Bewegung aus der Schulter.'],
  ['single_arm_cable_row', 'Einarmiger Kabelzug', 'lats', ['upper_back', 'biceps'], 'cable', 'compound', false, 'Ellbogen nah am Körper zur Hüfte ziehen.'],

  // Rücken – oberer Rücken
  ['chest_supported_row', 'Brustgestütztes Rudern (Maschine)', 'upper_back', ['lats', 'rear_delts', 'biceps'], 'machine', 'compound', true, 'Brust am Polster, Schulterblätter aktiv zurückziehen.'],
  ['chest_supported_row_dumbbell', 'Brustgestütztes Rudern (Kurzhantel)', 'upper_back', ['lats', 'rear_delts', 'biceps'], 'dumbbell', 'compound', true, 'Schrägbank, Kurzhanteln unten voll hängen lassen.'],
  ['seated_cable_row', 'Rudern am Kabel (eng)', 'upper_back', ['lats', 'biceps'], 'cable', 'compound', true, 'Vorne Dehnung zulassen, Oberkörper stabil.'],
  ['barbell_row', 'Langhantelrudern', 'upper_back', ['lats', 'biceps', 'lower_back'], 'barbell', 'compound', false, 'Rücken gerade, Stange zum Bauchnabel.'],
  ['wide_row_machine', 'Rudern breit (Maschine)', 'upper_back', ['rear_delts', 'lats', 'biceps'], 'machine', 'compound', true, 'Breiter Griff, Ellbogen nach außen – oberer Rücken.'],
  // Rücken – unterer Rücken
  ['hyperextension', 'Hyperextensions Kurzhanteln', 'lower_back', ['glutes', 'hamstrings'], 'machine', 'isolation', false, 'Hüfte am Polsterrand, Rücken neutral – Bewegung aus der Hüfte. Zusatzgewicht vor der Brust halten.'],

  ['reverse_fly_machine', 'Reverse Butterfly (Maschine)', 'rear_delts', ['upper_back'], 'machine', 'isolation', true, 'Arme weit, Bewegung aus der hinteren Schulter.'],

  // Schultern
  ['cable_lateral_raise', 'Seitheben (Kabel)', 'side_delts', [], 'cable', 'isolation', true, 'Kabel hinter dem Körper, Spannung auch unten.'],
  ['dumbbell_lateral_raise', 'Seitheben (Kurzhantel)', 'side_delts', [], 'dumbbell', 'isolation', true, 'Leicht nach vorne geneigt, bis Schulterhöhe.'],
  ['machine_lateral_raise', 'Seitheben (Maschine)', 'side_delts', [], 'machine', 'isolation', false, 'Ellbogen führen, Schultern unten.'],
  ['shoulder_press_machine', 'Schulterdrücken (Maschine)', 'front_delts', ['triceps', 'side_delts'], 'machine', 'compound', true, 'Tief starten, ohne Hohlkreuz drücken.'],
  ['shoulder_press_dumbbell', 'Schulterdrücken (Kurzhantel)', 'front_delts', ['triceps', 'side_delts'], 'dumbbell', 'compound', false, 'Sitzend mit Lehne, Kurzhanteln bis Ohrhöhe.'],
  ['rear_delt_raise_dumbbell', 'Vorgebeugtes Seitheben (Kurzhantel)', 'rear_delts', ['upper_back'], 'dumbbell', 'isolation', false, 'Oberkörper vorgebeugt, Arme seitlich anheben – hintere Schulter.'],
  ['face_pull', 'Face Pulls', 'rear_delts', ['upper_back'], 'cable', 'isolation', false, 'Seil zur Stirn, Ellbogen hoch und nach außen.'],

  // Bizeps
  ['bayesian_curl', 'Bayesian Curls (Kabel)', 'biceps', ['forearms'], 'cable', 'isolation', true, 'Kabel hinter dem Körper – Bizeps in gedehnter Position.'],
  ['incline_dumbbell_curl', 'Schrägbank-Curls (Kurzhantel)', 'biceps', ['forearms'], 'dumbbell', 'isolation', true, 'Arme hängen hinter dem Körper, volle Streckung unten.'],
  ['preacher_curl', 'Preacher Curls (SZ-Stange)', 'biceps', ['forearms'], 'ez_bar', 'isolation', false, 'Unten fast gestreckt, kontrolliert absenken.'],
  ['hammer_curl_machine', 'Hammercurls (Maschine)', 'biceps', ['forearms'], 'machine', 'isolation', false, 'Neutralgriff, Ellbogen vorne halten, kontrolliert absenken.'],
  ['preacher_curl_machine', 'Preacher Curls (Maschine)', 'biceps', ['forearms'], 'machine', 'isolation', true, 'Oberarme voll aufs Polster, unten fast strecken – Bizeps in gedehnter Position.'],
  ['hammer_curl', 'Hammer Curls', 'biceps', ['forearms'], 'dumbbell', 'isolation', false, 'Neutralgriff, Ellbogen bleiben am Körper.'],
  ['barbell_curl', 'Langhantelcurls', 'biceps', ['forearms'], 'barbell', 'isolation', false, 'Ohne Schwung, Ellbogen fixiert.'],

  // Trizeps
  ['overhead_cable_extension', 'Überkopf-Trizepsdrücken (Kabel)', 'triceps', [], 'cable', 'isolation', true, 'Arme über dem Kopf – langer Trizepskopf in Dehnung.'],
  ['overhead_dumbbell_extension', 'Überkopf-Trizepsdrücken (Kurzhantel)', 'triceps', [], 'dumbbell', 'isolation', true, 'Sitzend, Kurzhantel tief hinter den Kopf.'],
  ['skull_crusher', 'Skull Crusher (SZ-Stange)', 'triceps', [], 'ez_bar', 'isolation', true, 'Stange hinter den Kopf führen, Ellbogen stabil.'],
  ['triceps_extension_machine', 'Trizepsdrücken (Maschine)', 'triceps', [], 'machine', 'isolation', false, 'Ellbogen fest aufs Polster, nur der Unterarm bewegt sich, unten voll strecken.'],
  ['triceps_pushdown', 'Pushdowns (Kabel)', 'triceps', [], 'cable', 'isolation', false, 'Ellbogen am Körper, unten voll strecken.'],

  // Quadrizeps
  ['squat_barbell', 'Kniebeuge (Langhantel)', 'quads', ['glutes', 'adductors'], 'barbell', 'compound', true, 'Tief, Knie folgen den Zehen, Rumpf fest.'],
  ['hack_squat', 'Hackenschmidt-Kniebeuge', 'quads', ['glutes', 'adductors'], 'machine', 'compound', true, 'Tief absenken, Füße schulterbreit.'],
  ['leg_press', 'Beinpresse', 'quads', ['glutes', 'adductors'], 'machine', 'compound', true, 'Tief, ohne dass das Becken abhebt.'],
  ['leg_extension', 'Beinstrecker', 'quads', [], 'machine', 'isolation', true, 'Lehne zurück – Quadrizeps in gedehnter Position.'],
  ['bulgarian_split_squat', 'Bulgarische Split Squats', 'quads', ['glutes', 'adductors'], 'dumbbell', 'compound', true, 'Hinterer Fuß auf der Bank, tief ins vordere Bein.'],
  ['smith_squat', 'Kniebeuge (Multipresse)', 'quads', ['glutes', 'adductors'], 'smith', 'compound', false, 'Füße leicht vor dem Körper, tief absenken.'],
  ['v_squat', 'V-Squat (Maschine)', 'quads', ['glutes', 'adductors'], 'machine', 'compound', true, 'Tief absenken, Rücken am Polster.'],

  // Beinbizeps
  ['seated_leg_curl', 'Sitzender Beinbeuger', 'hamstrings', [], 'machine', 'isolation', true, 'Oberkörper leicht nach vorne – mehr Dehnung.'],
  ['lying_leg_curl', 'Liegender Beinbeuger', 'hamstrings', [], 'machine', 'isolation', false, 'Hüfte am Polster, kontrolliert absenken.'],
  ['romanian_deadlift', 'Rumänisches Kreuzheben', 'hamstrings', ['glutes', 'lower_back', 'upper_back'], 'barbell', 'compound', true, 'Hüfte nach hinten, Stange nah am Bein, Dehnung spüren.'],
  ['romanian_deadlift_dumbbell', 'Rumänisches Kreuzheben (Kurzhantel)', 'hamstrings', ['glutes', 'lower_back'], 'dumbbell', 'compound', false, 'Hüfte nach hinten, Rücken neutral.'],
  ['nordic_curl', 'Nordic Curls', 'hamstrings', [], 'bodyweight', 'isolation', false, 'Langsam nach vorne ablassen.', 'reps'],

  // Gesäß
  ['hip_thrust', 'Hip Thrust', 'glutes', ['hamstrings'], 'barbell', 'compound', true, 'Oben Gesäß anspannen, Kinn zur Brust.'],
  ['hip_thrust_machine', 'Hip Thrust (Maschine)', 'glutes', ['hamstrings'], 'machine', 'compound', false, 'Volle Hüftstreckung oben.'],
  ['cable_kickback', 'Kabel-Kickbacks', 'glutes', [], 'cable', 'isolation', false, 'Bein nach hinten, Becken stabil.'],
  ['hip_abduction', 'Abduktoren-Maschine', 'glutes', [], 'machine', 'isolation', false, 'Oberkörper leicht nach vorne für mehr Gesäß.'],
  ['hip_adduction', 'Adduktoren-Maschine', 'adductors', [], 'machine', 'isolation', false, 'Weit öffnen, kontrolliert schließen.'],

  // Waden
  ['standing_calf_raise', 'Wadenheben stehend', 'calves', [], 'machine', 'isolation', true, 'Unten volle Dehnung kurz halten.'],
  ['leg_press_calf_raise', 'Wadenheben an der Beinpresse', 'calves', [], 'machine', 'isolation', false, 'Fußballen am Rand, volle Bewegung.'],
  ['seated_calf_raise', 'Wadenheben sitzend', 'calves', [], 'machine', 'isolation', false, 'Langsam, unten Dehnung.'],

  // Unterarme
  ['wrist_curl', 'Handgelenk-Curls (Kurzhantel)', 'forearms', [], 'dumbbell', 'isolation', false, 'Unterarm auf der Bank auflegen, Hantel aus dem Handgelenk heben und kontrolliert absenken.'],

  // Bauch
  ['machine_crunch', 'Crunch (Maschine)', 'abs', [], 'machine', 'isolation', false, 'Oberkörper einrollen statt aus der Hüfte ziehen, unten kurz halten.'],
  ['cable_crunch', 'Kabel-Crunches', 'abs', [], 'cable', 'isolation', true, 'Wirbelsäule einrollen, Hüfte bleibt fix.'],
  ['hanging_leg_raise', 'Hängendes Beinheben', 'abs', [], 'bodyweight', 'isolation', true, 'Becken einrollen, ohne Schwung.', 'reps'],
  ['ab_wheel', 'Ab-Wheel', 'abs', [], 'bodyweight', 'isolation', false, 'Rumpf fest, kein Hohlkreuz.', 'reps'],
  ['plank', 'Unterarmstütz (Plank)', 'abs', [], 'bodyweight', 'isolation', false, 'Körper gerade, Bauch fest.', 'time'],
]

/** Platten-Geräte ohne feste Stufen: Gewicht wächst in größeren Schritten (Standard je Ausrüstung: 2,5 kg) */
const STEP_OVERRIDES: Record<string, number> = { leg_press: 20, hack_squat: 20, preacher_curl_machine: 5, smith_incline_press: 10, wide_row_machine: 20, chest_supported_row: 20, chest_press_machine: 10, smith_bench_press: 10, hyperextension: 4, hammer_curl: 4, romanian_deadlift_dumbbell: 4 }

export const BUILTIN_EXERCISES: Exercise[] = DEFS.map(
  ([key, name, primaryMuscle, secondaryMuscles, equipment, category, isRecommended, cue, type]) => ({
    // Deterministische ID für eingebaute Übungen → Updates überschreiben dieselbe Zeile
    id: `ex_${key}`,
    key,
    name,
    primaryMuscle,
    secondaryMuscles,
    equipment,
    category,
    type: type ?? 'weight_reps',
    isRecommended,
    isCustom: false,
    cue,
    defaultWeightStep: STEP_OVERRIDES[key] ?? DEFAULT_WEIGHT_STEP[equipment],
  }),
)

import Dexie, { type EntityTable } from 'dexie'
import type {
  BodyEntry,
  CardioSession,
  Exercise,
  Machine,
  PersonalRecord,
  Plan,
  PlanDay,
  PlanExercise,
  SettingRow,
  Workout,
  WorkoutExercise,
  WorkoutSet,
} from './types'

export class SzaneGymDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>
  plans!: EntityTable<Plan, 'id'>
  planDays!: EntityTable<PlanDay, 'id'>
  planExercises!: EntityTable<PlanExercise, 'id'>
  workouts!: EntityTable<Workout, 'id'>
  workoutExercises!: EntityTable<WorkoutExercise, 'id'>
  workoutSets!: EntityTable<WorkoutSet, 'id'>
  personalRecords!: EntityTable<PersonalRecord, 'id'>
  settings!: EntityTable<SettingRow, 'key'>
  bodyEntries!: EntityTable<BodyEntry, 'id'>
  machines!: EntityTable<Machine, 'id'>
  cardioSessions!: EntityTable<CardioSession, 'id'>

  constructor(name = 'szanegym') {
    super(name)
    // Schema-Änderungen: NIE eine bestehende Version ändern, sondern eine neue Version anhängen
    // (inkl. .upgrade(...) für Datenmigrationen). Booleans sind in IndexedDB nicht indizierbar.
    this.version(1).stores({
      exercises: 'id, &key, primaryMuscle, name',
      plans: 'id, updatedAt',
      planDays: 'id, planId, [planId+orderIndex]',
      planExercises: 'id, planDayId, exerciseId, [planDayId+orderIndex]',
      workouts: 'id, planDayId, startedAt',
      workoutExercises: 'id, workoutId, exerciseId, [workoutId+orderIndex]',
      workoutSets: 'id, workoutExerciseId, [workoutExerciseId+orderIndex]',
      personalRecords: 'id, exerciseId, [exerciseId+type]',
      settings: 'key',
    })
    // v2: Körperdaten / Gewichtstracking
    this.version(2).stores({
      bodyEntries: 'id, &date',
    })
    // v3: Gerätekatalog (nur neue Tabelle – bestehende Daten bleiben unberührt)
    this.version(3).stores({
      machines: 'id, &catalogKey, name',
    })
    // v4: Ausdauertraining (nur neue Tabelle)
    this.version(4).stores({
      cardioSessions: 'id, date',
    })
  }
}

export const db = new SzaneGymDB()

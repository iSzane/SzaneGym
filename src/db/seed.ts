import type { SzaneGymDB } from './db'
import { newCustomKey } from './exercises'
import { BUILTIN_EXERCISES, SEED_VERSION } from './seed/exercises'
import { getSettings, setSetting } from './settings'
import { loadKind } from '@/domain/load'

/**
 * Legt die eingebauten Übungen an bzw. aktualisiert sie, wenn SEED_VERSION gestiegen ist.
 * Eigene Übungen (isCustom) bleiben unberührt – außer ihr Schlüssel gehört inzwischen einer eingebauten Übung
 * (siehe resolveKeyConflicts). Mehrfacher Aufruf ist unbedenklich.
 */
export async function ensureSeed(db: SzaneGymDB): Promise<void> {
  await db.transaction('rw', [db.exercises, db.planExercises, db.workoutExercises, db.personalRecords, db.settings], async () => {
    const { seedVersion, rirResetDone } = await getSettings(db)
    // Einmalig: RIR ist jetzt standardmäßig aus (vorher an) – wer es braucht, schaltet es in den Einstellungen wieder ein
    if (!rirResetDone) {
      await setSetting('showRir', false, db)
      await setSetting('rirResetDone', true, db)
    }
    if (seedVersion >= SEED_VERSION) return
    await resolveKeyConflicts(db)
    await db.exercises.bulkPut(BUILTIN_EXERCISES)
    await setSetting('seedVersion', SEED_VERSION, db)
  })
}

/**
 * Wer einen Plan aus einer neueren App-Version importiert, bekommt dort noch unbekannte Übungen als eigene Übung mit dem
 * Schlüssel des Katalogs. Bringt ein Update dieselbe Übung mit, gäbe es den eindeutigen Schlüssel doppelt.
 * Dann übernimmt die eingebaute Übung Pläne, Verlauf, Rekorde und Stern. Wird die eigene Übung anders erfasst
 * (z. B. Sekunden statt Gewicht), bleibt sie eigenständig und bekommt nur einen neuen Schlüssel.
 */
async function resolveKeyConflicts(db: SzaneGymDB): Promise<void> {
  const builtin = new Map(BUILTIN_EXERCISES.map((e) => [e.key, e]))
  const conflicts = await db.exercises.filter((e) => builtin.has(e.key) && builtin.get(e.key)!.id !== e.id).toArray()
  for (const own of conflicts) {
    const target = builtin.get(own.key)!
    if (loadKind(own) !== loadKind(target)) {
      await db.exercises.update(own.id, { key: newCustomKey(), isCustom: true })
      continue
    }
    const moved = { exerciseId: target.id }
    await db.planExercises.where('exerciseId').equals(own.id).modify(moved)
    await db.workoutExercises.where('exerciseId').equals(own.id).modify(moved)
    await db.personalRecords.where('exerciseId').equals(own.id).modify(moved)
    const { starOverrides, seatHeights } = await getSettings(db)
    if (starOverrides && own.id in starOverrides) {
      const { [own.id]: star, ...rest } = starOverrides
      await setSetting('starOverrides', { ...rest, [target.id]: star! }, db)
    }
    if (seatHeights?.[own.id]) {
      const { [own.id]: seat, ...rest } = seatHeights
      await setSetting('seatHeights', { [target.id]: seat!, ...rest }, db)
    }
    await db.exercises.delete(own.id)
  }
}

import type { SzaneGymDB } from './db'
import { BUILTIN_EXERCISES, SEED_VERSION } from './seed/exercises'
import { getSettings, setSetting } from './settings'

/**
 * Legt die eingebauten Übungen an bzw. aktualisiert sie, wenn SEED_VERSION gestiegen ist.
 * Eigene Übungen (isCustom) werden nie angefasst. Mehrfacher Aufruf ist unbedenklich.
 */
export async function ensureSeed(db: SzaneGymDB): Promise<void> {
  await db.transaction('rw', db.exercises, db.settings, async () => {
    const { seedVersion, rirResetDone } = await getSettings(db)
    // Einmalig: RIR ist jetzt standardmäßig aus (vorher an) – wer es braucht, schaltet es in den Einstellungen wieder ein
    if (!rirResetDone) {
      await setSetting('showRir', false, db)
      await setSetting('rirResetDone', true, db)
    }
    if (seedVersion >= SEED_VERSION) return
    await db.exercises.bulkPut(BUILTIN_EXERCISES)
    await setSetting('seedVersion', SEED_VERSION, db)
  })
}

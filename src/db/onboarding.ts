import type { SzaneGymDB } from './db'
import { db as defaultDb } from './db'
import { getSettings, setSetting } from './settings'

/**
 * Den Rundgang sehen nur neue Nutzer: Wer beim Update schon Trainings hat, gilt als eingewöhnt
 * und bekommt ihn nicht ungefragt (in den Einstellungen bleibt er abrufbar). Schreibt nur ein neues Feld.
 */
export async function markTutorialForExistingUsers(db: SzaneGymDB = defaultDb): Promise<void> {
  const settings = await getSettings(db)
  if (settings.tutorialDone != null) return
  if ((await db.workouts.count()) > 0) await setSetting('tutorialDone', true, db)
}

/** Beginn des ersten abgeschlossenen Trainings (undefined = noch keins) */
export async function firstWorkoutAt(db: SzaneGymDB = defaultDb): Promise<number | undefined> {
  const done = await db.workouts.filter((w) => !!w.endedAt).toArray()
  return done.length ? Math.min(...done.map((w) => w.startedAt)) : undefined
}

import { useLiveQuery } from 'dexie-react-hooks'
import type { SzaneGymDB } from './db'
import { db as defaultDb } from './db'
import type { Settings } from './types'

export const DEFAULT_SETTINGS: Settings = {
  unit: 'kg',
  restCompoundSeconds: 150,
  restIsolationSeconds: 90,
  showRir: false,
  showRestTimer: false,
  inputMode: 'keyboard',
  userName: '',
  showSuggestions: true,
  showCardio: false,
  seedVersion: 0,
}

export async function getSettings(db: SzaneGymDB = defaultDb): Promise<Settings> {
  const rows = await db.settings.toArray()
  const stored = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Partial<Settings>
  return { ...DEFAULT_SETTINGS, ...stored }
}

export async function setSetting<K extends keyof Settings>(
  key: K,
  value: Settings[K],
  db: SzaneGymDB = defaultDb,
): Promise<void> {
  await db.settings.put({ key, value })
}

/** Reaktive Einstellungen für React-Komponenten (undefined während des ersten Ladens). */
export function useSettings(): Settings | undefined {
  return useLiveQuery(() => getSettings(), [])
}

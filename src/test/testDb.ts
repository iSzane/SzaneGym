import { afterEach } from 'vitest'
import { SzaneGymDB } from '@/db/db'
import { ensureSeed } from '@/db/seed'
import { newId } from '@/lib/id'

const open: SzaneGymDB[] = []

afterEach(async () => {
  await Promise.all(open.splice(0).map((d) => d.delete()))
})

/** Frische, befüllte Test-Datenbank (wird nach jedem Test gelöscht). */
export async function freshDb(): Promise<SzaneGymDB> {
  const db = new SzaneGymDB(`test-${newId()}`)
  open.push(db)
  await ensureSeed(db)
  return db
}

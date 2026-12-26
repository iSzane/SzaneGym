import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { latestNotes, notesSince, WHATS_NEW } from './whatsNew'

const notes = { '0.40.0': ['a'], '0.41.0': ['b'], '0.42.0': ['c'] }

describe('Neu in dieser Version', () => {
  it('sammelt alles seit der zuletzt gesehenen Version, neueste zuerst', () => {
    expect(notesSince('0.39.2', '0.41.3', notes)).toEqual(['b', 'a'])
    expect(notesSince('0.9.0', '0.40.0', notes)).toEqual(['a'])
  })
  it('zeigt bei reinen Fehlerbehebungen und nach dem Ansehen nichts', () => {
    expect(notesSince('0.41.0', '0.41.1', notes)).toEqual([])
    expect(notesSince('0.42.0', '0.41.0', notes)).toEqual([])
  })
  it('Einstellungen zeigen die neueste Version mit Einträgen', () => {
    expect(latestNotes('0.41.5', notes)).toEqual(['b'])
    expect(latestNotes('0.1.0', notes)).toEqual([])
  })
  it('jede Version hat 2 bis 5 Punkte und steht im CHANGELOG', () => {
    const changelog = readFileSync('CHANGELOG.md', 'utf8')
    for (const [version, items] of Object.entries(WHATS_NEW)) {
      expect(items.length).toBeGreaterThanOrEqual(2)
      expect(items.length).toBeLessThanOrEqual(5)
      expect(changelog).toContain(`## [${version}]`)
    }
  })
})

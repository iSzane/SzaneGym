// @vitest-environment jsdom
// H3: Lehnt der Browser das Teilen ab (iPhone: Tippen liegt zu lange zurück), geht das Backup nicht verloren.
import { within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getSettings } from '@/db/settings'
import { parseBackup } from '@/domain/backup'
import { db, freshApp, renderApp, screen, waitFor } from '../ui'

beforeEach(freshApp)
afterEach(() => vi.unstubAllGlobals())

function stubShare(...results: ('ok' | 'notAllowed' | 'abort')[]) {
  const share = vi.fn(async (data: ShareData) => {
    void data
    const r = results.shift() ?? 'ok'
    if (r === 'notAllowed') throw new DOMException('Must be handling a user gesture', 'NotAllowedError')
    if (r === 'abort') throw new DOMException('Share canceled', 'AbortError')
  })
  Object.defineProperty(navigator, 'share', { value: share, configurable: true })
  Object.defineProperty(navigator, 'canShare', { value: () => true, configurable: true })
  return share
}

describe('Backup teilen (Oberfläche)', () => {
  it('Teilen abgelehnt → Fenster „bereit“ → erneut teilen klappt und Backup zählt', async () => {
    const share = stubShare('notAllowed', 'ok')
    const { user } = renderApp('/settings')
    await user.click(await screen.findByRole('button', { name: 'Sichern' }))

    const sheet = await screen.findByRole('dialog', { name: /SzaneGym Backup ist bereit/ })
    expect((await getSettings(db)).lastBackupAt).toBeUndefined()
    await user.click(within(sheet).getByRole('button', { name: /Teilen/ }))

    await waitFor(async () => expect((await getSettings(db)).lastBackupAt).toBeTypeOf('number'))
    expect(share).toHaveBeenCalledTimes(2)
    const file = (share.mock.calls[1]![0].files as File[])[0]!
    // dieselbe fertige Datei wie beim ersten Versuch, vollständig lesbar
    expect(share.mock.calls[0]![0].files![0]).toBe(file)
    expect(parseBackup(await file.text()).data.plans.length).toBeGreaterThan(0)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('im Fenster herunterladen statt teilen', async () => {
    stubShare('notAllowed')
    const createObjectURL = vi.fn(() => 'blob:x')
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL: () => {} }))
    const { user } = renderApp('/settings')
    await user.click(await screen.findByRole('button', { name: 'Sichern' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /Herunterladen/ }))
    await waitFor(async () => expect((await getSettings(db)).lastBackupAt).toBeTypeOf('number'))
    expect(createObjectURL).toHaveBeenCalled()
    expect(await screen.findByText('Backup heruntergeladen')).toBeInTheDocument()
  })

  it('Abbrechen im Teilen-Menü zeigt kein Fenster und zählt nicht als Backup', async () => {
    stubShare('abort')
    const { user } = renderApp('/settings')
    await user.click(await screen.findByRole('button', { name: 'Sichern' }))
    await new Promise((r) => setTimeout(r, 100))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect((await getSettings(db)).lastBackupAt).toBeUndefined()
  })
})

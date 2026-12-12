// @vitest-environment jsdom
// Symbol für Trainingstage: im Tag-Menü wählen, überall anzeigen, teilen
import { cleanup, within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { copyDay, getDays, setDayIcon } from '@/db/plans'
import { getSettings } from '@/db/settings'
import { exportPlan, importPlan, parseImport, planFileToJson } from '@/domain/shareFormat'
import { DAY_ICONS, dayIconDef } from '@/lib/dayIcons'
import { db, freshApp, renderApp, screen, waitFor } from '../ui'

beforeEach(freshApp)

describe('Symbol des Trainingstags', () => {
  it('Katalog: eindeutige, gültige Schlüssel und Namen', () => {
    const keys = DAY_ICONS.map((i) => i.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(new Set(DAY_ICONS.map((i) => i.label)).size).toBe(keys.length)
    for (const k of keys) expect(k).toMatch(/^[a-z_]{1,30}$/)
    expect(keys.length).toBeGreaterThanOrEqual(30)
    // Frühere Muskelkarten-Schlüssel zeigen das passende Körper-Symbol
    expect(dayIconDef('legs')?.key).toBe('line_legs')
    expect(dayIconDef('pull')?.key).toBe('line_back')
  })

  it('im Tag-Menü wählen → steht im Kopf, in der Planliste und auf der Startseite; wieder entfernen', async () => {
    const { activePlanId } = await getSettings(db)
    const [day] = await getDays(activePlanId!, db)
    const { user } = renderApp(`/plans/${activePlanId}/days/${day!.id}`)
    await user.click(await screen.findByRole('button', { name: 'Tag-Menü' }))
    await user.click(await screen.findByRole('button', { name: 'Symbol wählen' }))
    const sheet = await screen.findByRole('dialog', { name: 'Symbol des Tags' })
    await user.click(within(sheet).getByRole('button', { name: 'Brust' }))
    await waitFor(async () => expect((await db.planDays.get(day!.id))?.icon).toBe('line_chest'))
    expect(await screen.findByRole('img', { name: 'Brust' })).toBeInTheDocument()

    // Menü zeigt die Wahl, Entfernen bringt das Kürzel zurück
    await user.click(screen.getByRole('button', { name: 'Tag-Menü' }))
    await user.click(await screen.findByRole('button', { name: 'Symbol: Brust' }))
    const again = await screen.findByRole('dialog', { name: 'Symbol des Tags' })
    expect(within(again).getByRole('button', { name: 'Brust' })).toHaveAttribute('aria-pressed', 'true')
    await user.click(within(again).getByRole('button', { name: /Kein Symbol/ }))
    await waitFor(async () => expect((await db.planDays.get(day!.id))?.icon).toBeUndefined())
  })

  it('Planliste und Startseite zeigen das Symbol', async () => {
    const { activePlanId } = await getSettings(db)
    const days = await getDays(activePlanId!, db)
    await setDayIcon(days[0]!.id, 'line_legs', db)
    renderApp('/plans')
    expect(await screen.findByRole('img', { name: 'Beine' })).toBeInTheDocument()
    cleanup()
    renderApp('/')
    expect(await screen.findByRole('img', { name: 'Beine' })).toBeInTheDocument()
  })

  it('wird beim Kopieren und Teilen mitgenommen; unbekannte Symbole stören nicht', async () => {
    const { activePlanId } = await getSettings(db)
    const [day] = await getDays(activePlanId!, db)
    await setDayIcon(day!.id, 'pull', db)
    const copy = await copyDay(day!.id, activePlanId!, db)
    expect(copy.icon).toBe('pull')

    const file = parseImport(planFileToJson(await exportPlan(activePlanId!, { includeWeights: false }, db)))
    expect(file.plan.days[0]!.icon).toBe('pull')
    const imported = await importPlan(file, 'copy', db)
    expect((await getDays(imported.id, db))[0]!.icon).toBe('pull')

    // Ein Symbol aus einer neueren App-Version: wird gespeichert, aber nicht angezeigt
    await setDayIcon(day!.id, 'future_icon', db)
    renderApp('/plans')
    await screen.findByText(day!.name)
    expect(document.querySelector('[aria-label="future_icon"]')).toBeNull()
  })
})

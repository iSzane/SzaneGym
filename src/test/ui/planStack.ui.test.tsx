// @vitest-environment jsdom
// +/− im Plan-Editor springen über die echten Gerätestufen
import { exerciseParts } from '@/lib/exerciseName'
import { within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { addCustomMachine, updateMachine } from '@/db/machines'
import { getDayExercises, getDays } from '@/db/plans'
import { getSettings } from '@/db/settings'
import { db, freshApp, renderApp, screen, waitFor } from '../ui'

beforeEach(freshApp)

describe('Plan-Editor mit Gerät (Oberfläche)', () => {
  it('Startgewicht: Festlegen nimmt die nächste Stufe, −/+ springen über Stufen und Zusatzstifte', async () => {
    const { activePlanId } = await getSettings(db)
    const [day] = await getDays(activePlanId!, db)
    const pes = await getDayExercises(day!.id, db)
    const exercises = await db.exercises.bulkGet(pes.map((pe) => pe.exerciseId))
    const idx = exercises.findIndex((e) => e?.equipment === 'machine')
    const pe = pes[idx]!
    await db.planExercises.update(pe.id, { startWeight: undefined, setPlans: undefined })
    const machine = await addCustomMachine('Teststapel', 'selectorized', db)
    await updateMachine(machine.id, { weights: [5, 12, 19], addOns: [2.5] }, db)

    const { user } = renderApp(`/plans/${activePlanId}/days/${day!.id}`)
    await user.click(await screen.findByText(exerciseParts(exercises[idx]).title))
    const sheet = await screen.findByRole('dialog')
    await user.selectOptions(within(sheet).getByRole('combobox', { name: 'Gerät' }), machine.id)
    await waitFor(async () => expect((await db.planExercises.get(pe.id))?.machineId).toBe(machine.id))
    // Erst weiter, wenn auch der Dialog das Gerät kennt
    await waitFor(() => expect(within(sheet).getByRole('combobox', { name: 'Gerät' })).toHaveValue(machine.id))

    await user.click(within(sheet).getByRole('button', { name: 'Festlegen' }))
    const field = () => within(sheet).getByRole('textbox', { name: 'Gewicht' }) as HTMLInputElement
    // 20 kg gibt es nicht – nächstliegend ist 19 (bzw. 21,5 mit Stift: 19 liegt näher)
    await waitFor(() => expect(field().value).toBe('19'))
    const minus = within(sheet).getByRole('button', { name: 'Gewicht verringern' })
    const plus = within(sheet).getByRole('button', { name: 'Gewicht erhöhen' })

    await user.click(plus)
    await waitFor(() => expect(field().value).toBe('21,5'))
    expect(plus).toBeDisabled()
    await user.click(minus)
    await waitFor(() => expect(field().value).toBe('19'))
    await user.click(minus)
    await waitFor(() => expect(field().value).toBe('14,5'))
    expect((await db.planExercises.get(pe.id))?.startWeight).toBe(14.5)
  })
})

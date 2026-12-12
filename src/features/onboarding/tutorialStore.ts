import { create } from 'zustand'

/** Läuft der Rundgang gerade, und bei welchem Schritt? */
export const useTutorial = create<{ open: boolean; step: number }>(() => ({ open: false, step: 0 }))

/** Rundgang von vorn beginnen (erster Start oder aus den Einstellungen) */
export const startTutorial = () => useTutorial.setState({ open: true, step: 0 })

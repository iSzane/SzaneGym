import './lib/zodConfig'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { App } from './app/App'
import { ErrorScreen } from './app/ErrorScreen'
import { db } from './db/db'
import { ensureSeed } from './db/seed'
import { ensureDefaultPlan } from './domain/templates'
import { requestPersistentStorage } from './platform'
import { runAutoBackupIfDue } from './platform/autoBackup'
import { syncPlanStartWeights } from './db/workouts'
import { markTutorialForExistingUsers } from './db/onboarding'

const root = createRoot(document.getElementById('root')!)

async function start() {
  try {
    await ensureSeed(db)
    await ensureDefaultPlan(db)
    // Bestehende Nutzer (mit Trainings) bekommen den Rundgang nicht ungefragt
    await markTutorialForExistingUsers(db)
  } catch (err) {
    console.error('Datenbank konnte nicht initialisiert werden', err)
    root.render(<ErrorScreen error={err} startup />)
    return
  }
  void requestPersistentStorage()
  root.render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
  // Android: alle 7 Tage still eine Sicherung in Dokumente/SzaneGym
  void runAutoBackupIfDue(db)
  // Gewichte im Plan auf den aktuellen Stand bringen (ältere Versionen haben sie nicht mitwachsen lassen)
  void syncPlanStartWeights(undefined, db)
}

void start()

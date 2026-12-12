import { useLiveQuery } from 'dexie-react-hooks'
import { DatabaseBackup } from 'lucide-react'
import { useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { firstWorkoutAt } from '@/db/onboarding'
import { setSetting, useSettings } from '@/db/settings'
import { BACKUP_REMINDER_DAYS, BACKUP_SNOOZE_DAYS, backupReminderDue, daysSinceBackup } from '@/domain/backupReminder'
import { createBackup } from '@/features/settings/backupAction'

/**
 * Erinnerung ans Backup: nach 14 Tagen ohne Sicherung erscheint beim Öffnen der Startseite ein Fenster
 * mit „Jetzt sichern“. „Später“ verschiebt sie um 3 Tage. Android zählt die automatische Sicherung mit,
 * dort kommt die Erinnerung also nur, wenn diese nicht klappt.
 */
export function BackupReminder({ enabled }: { enabled: boolean }) {
  const settings = useSettings()
  const first = useLiveQuery(async () => (await firstWorkoutAt()) ?? null, [])
  // Einmal pro App-Start prüfen – nicht mitten in der Nutzung auftauchen, wenn die Uhr die Grenze überschreitet
  const [now] = useState(() => Date.now())
  const [dismissed, setDismissed] = useState(false)

  if (!settings || first === undefined) return null
  const due = enabled && !dismissed && backupReminderDue(settings, first ?? undefined, now)
  const days = daysSinceBackup(settings, now)

  const later = () => {
    setDismissed(true)
    void setSetting('backupReminderSnoozedUntil', Date.now() + BACKUP_SNOOZE_DAYS * 86_400_000)
  }
  // Fenster sofort schließen (iPhone: ggf. erscheint danach „Backup ist bereit“). Abgebrochen → nächster Start erinnert wieder
  const save = () => {
    setDismissed(true)
    void createBackup()
  }

  return (
    <Sheet open={due} onClose={later} title="Zeit für ein Backup">
      <div className="mb-4 flex gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-orange-400/15 text-orange-400">
          <DatabaseBackup className="size-6" />
        </span>
        <p className="text-muted">
          {days == null ? 'Du hast deine Daten noch nie gesichert.' : `Deine letzte Sicherung ist ${days} Tage her.`} Deine Trainings liegen nur
          auf diesem Handy – geht es verloren oder wird die App gelöscht, sind sie weg.
        </p>
      </div>
      <p className="mb-5 text-sm text-muted">
        Speichere das Backup z. B. in Google Drive, iCloud oder schick es dir per WhatsApp. Die nächste Erinnerung kommt nach{' '}
        {BACKUP_REMINDER_DAYS} Tagen.
      </p>
      <div className="flex gap-3">
        <button className="h-14 flex-1 rounded-2xl border border-border bg-surface-2 font-semibold" onClick={later}>
          Später
        </button>
        <button className="h-14 flex-[2] rounded-2xl bg-accent font-semibold text-bg" onClick={save}>
          Jetzt sichern
        </button>
      </div>
    </Sheet>
  )
}

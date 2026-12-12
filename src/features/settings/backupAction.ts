import { toast } from '@/components/ui/Toast'
import { setSetting } from '@/db/settings'
import { backupFileName, exportBackup } from '@/domain/backup'
import { shareFile } from '@/platform/share'

/** Backup erstellen und teilen (Einstellungen und Backup-Erinnerung). true = gesichert */
export async function createBackup(): Promise<boolean> {
  try {
    const file = await exportBackup()
    const res = await shareFile(backupFileName(), JSON.stringify(file), 'SzaneGym Backup')
    if (res === 'cancelled') return false
    await setSetting('lastBackupAt', file.exportedAt)
    toast(res === 'downloaded' ? 'Backup heruntergeladen' : 'Backup geteilt – speichere es z. B. in Drive oder iCloud')
    return true
  } catch (err) {
    toast(err instanceof Error ? err.message : 'Backup fehlgeschlagen')
    return false
  }
}

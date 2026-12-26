import { ChevronRight } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Avatar } from '@/components/ui/Avatar'
import { FileTooLargeError, readTextFile } from '@/lib/file'
import { squareImageDataUrl } from '@/lib/image'
import { PageHeader } from '@/components/ui/PageHeader'
import { ConfirmSheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { setSetting, useSettings } from '@/db/settings'
import {
  BackupError,
  backupCounts,
  parseBackup,
  restoreBackup,
  type BackupFile,
} from '@/domain/backup'
import { shareBytes, shareFile } from '@/platform/share'
import { createBackup } from './backupAction'
import { latestNotes } from '@/app/whatsNew'
import { WhatsNewSheet } from '@/features/onboarding/WhatsNew'
import { startTutorial } from '@/features/onboarding/tutorialStore'
import { loadExportWorkouts } from '@/db/exportData'
import { exportFileName, workoutsToCsv, workoutsToPdfLines } from '@/domain/exportData'
import { buildPdf } from '@/domain/pdf'
import { relativeDay } from '@/db/stats'
import { formatRest } from '@/lib/format'
import type { Settings } from '@/db/types'
import { isNative, isStandalone, platformKind } from '@/platform'
import { AUTO_BACKUP_DIR, saveBeforeRestore } from '@/platform/autoBackup'

const PLATFORM_LABEL = { android: 'Android-App', 'ios-web': 'iPhone (Web-App)', web: 'Browser' } as const

export function SettingsPage() {
  const settings = useSettings()
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [newsOpen, setNewsOpen] = useState(false)
  const [pending, setPending] = useState<BackupFile | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const avatarInput = useRef<HTMLInputElement>(null)

  const onAvatar = async (file: File | undefined) => {
    if (!file) return
    try {
      await setSetting('avatar', await squareImageDataUrl(file))
      toast('Profilbild gespeichert')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Bild konnte nicht gelesen werden')
    }
  }

  const navigate = useNavigate()
  const doBackup = createBackup

  const doExport = async (kind: 'csv' | 'pdf') => {
    try {
      const workouts = await loadExportWorkouts(kind === 'pdf' ? { since: Date.now() - 30 * 86_400_000 } : {})
      if (workouts.length === 0) {
        toast(kind === 'pdf' ? 'Keine Trainings in den letzten 30 Tagen' : 'Noch keine Trainings zum Exportieren')
        return
      }
      const res =
        kind === 'csv'
          ? await shareFile(exportFileName('csv', 'trainings'), workoutsToCsv(workouts), 'SzaneGym Trainings (CSV)')
          : await shareBytes(
              exportFileName('pdf', 'bericht'),
              buildPdf(workoutsToPdfLines(workouts, { title: 'Trainingsbericht – letzte 30 Tage', owner: settings?.userName }), 'SzaneGym Trainingsbericht'),
              'application/pdf',
              'SzaneGym Trainingsbericht',
            )
      if (res !== 'cancelled') toast(res === 'downloaded' ? 'Datei heruntergeladen' : 'Export geteilt')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Export fehlgeschlagen')
    }
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      setPending(parseBackup(await readTextFile(file, 50)))
    } catch (err) {
      toast(err instanceof BackupError || err instanceof FileTooLargeError ? err.message : 'Datei konnte nicht gelesen werden')
    }
  }

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted)
  }, [])

  if (!settings) return null

  const update = <K extends keyof Settings>(key: K) => (value: Settings[K]) => void setSetting(key, value)
  const kind = platformKind()

  return (
    <>
      <PageHeader title="Einstellungen" backTo="/" />
      <div className="mx-auto max-w-lg space-y-6 px-4 pb-8">
        <Group title="Profil">
          <div className="flex items-center gap-3 px-4 py-3">
            <button onClick={() => avatarInput.current?.click()} aria-label="Profilbild ändern" className="rounded-full active:opacity-80">
              <Avatar src={settings.avatar} name={settings.userName} size={64} />
            </button>
            <div className="flex-1">
              <div>Profilbild</div>
              <div className="text-xs text-muted">Wird oben auf den Hauptseiten angezeigt</div>
            </div>
            <div className="flex flex-col gap-1.5">
              <button onClick={() => avatarInput.current?.click()} className="h-9 rounded-lg bg-surface-2 px-3 text-sm font-semibold">
                {settings.avatar ? 'Ändern' : 'Wählen'}
              </button>
              {settings.avatar && (
                <button onClick={() => void setSetting('avatar', undefined)} className="h-9 rounded-lg px-3 text-sm font-semibold text-warn">
                  Entfernen
                </button>
              )}
            </div>
            <input
              ref={avatarInput}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                void onAvatar(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>
          <Row label="Dein Name" hint="Erscheint beim Teilen von Plänen">
            <input
              defaultValue={settings.userName}
              onBlur={(e) => update('userName')(e.target.value.trim())}
              placeholder="Name"
              className="h-11 w-40 rounded-lg bg-surface-2 px-3 text-right outline-none"
            />
          </Row>
          <Row label="Körpergröße" hint="Für den BMI in den Körperdaten">
            <span className="flex items-center gap-1.5">
              <input
                defaultValue={settings.heightCm ?? ''}
                inputMode="numeric"
                placeholder="–"
                onBlur={(e) => {
                  const text = e.target.value.trim()
                  const n = Math.round(Number(text.replace(',', '.')))
                  if (!text) return update('heightCm')(undefined)
                  if (n >= 100 && n <= 250) return update('heightCm')(n)
                  // Vertippt: die bisherige Größe behalten statt sie zu löschen
                  e.target.value = settings.heightCm ? String(settings.heightCm) : ''
                  toast('Bitte eine Größe zwischen 100 und 250 cm eingeben')
                }}
                className="h-11 w-20 rounded-lg bg-surface-2 px-3 text-right outline-none"
              />
              <span className="text-muted">cm</span>
            </span>
          </Row>
          <Link to="/progress?tab=body" className="flex min-h-14 items-center gap-3 px-4 py-2 active:bg-surface-2">
            <div className="flex-1">
              <div>Körperdaten & Gewicht</div>
              <div className="text-xs text-muted">Gewicht, Körperfett, Bauchumfang eintragen</div>
            </div>
            <ChevronRight className="size-5 text-muted" />
          </Link>
        </Group>

        <Group title="Training">
          <Row label="Einheit">
            <Segmented
              value={settings.unit}
              options={[
                ['kg', 'kg'],
                ['lbs', 'lbs'],
              ]}
              onChange={update('unit')}
            />
          </Row>
          <Row label="Pause Grundübungen">
            <SecondsStepper value={settings.restCompoundSeconds} onChange={update('restCompoundSeconds')} />
          </Row>
          <Row label="Pause Isolationsübungen">
            <SecondsStepper value={settings.restIsolationSeconds} onChange={update('restIsolationSeconds')} />
          </Row>
          <Row stacked label="Eingabe von Gewicht & Wdh." hint="Per Tastatur, mit +/−-Buttons oder beidem">
            <Segmented
              value={settings.inputMode}
              options={[
                ['keyboard', 'Tastatur'],
                ['buttons', 'Buttons'],
                ['both', 'Beides'],
              ]}
              onChange={update('inputMode')}
            />
          </Row>
          <Row label="Pausentimer anzeigen" hint="Zeigt nach jedem Satz die Pause herunterzählend an">
            <Toggle checked={settings.showRestTimer} onChange={update('showRestTimer')} />
          </Row>
          <Row label="Empfehlungen" hint="Gewicht und Wiederholungen fürs nächste Training vorschlagen">
            <Toggle checked={settings.showSuggestions !== false} onChange={update('showSuggestions')} />
          </Row>
          <Row label="Ausdauertraining" hint="Eigener Tab: Einheiten erfassen und das Wochenziel verfolgen – standardmäßig aus">
            <Toggle checked={settings.showCardio === true} onChange={update('showCardio')} />
          </Row>
          <Row label="RIR-Eingabe anzeigen" hint="Wiederholungen im Tank – standardmäßig aus">
            <Toggle checked={settings.showRir} onChange={update('showRir')} />
          </Row>
        </Group>

        <Group title="Daten & Backup">
          <Row
            label="Backup erstellen"
            hint={settings.lastBackupAt ? `Zuletzt ${relativeDay(settings.lastBackupAt)}` : 'Noch nie gesichert'}
          >
            <button onClick={() => void doBackup()} className="h-11 rounded-lg bg-accent px-4 font-semibold text-bg">
              Sichern
            </button>
          </Row>
          {isNative() && (
            <Row
              label="Automatische Sicherung"
              hint={
                settings.autoBackupError
                  ? `Fehlgeschlagen: ${settings.autoBackupError}`
                  : `Alle 7 Tage in Dokumente/${AUTO_BACKUP_DIR} · ${settings.lastAutoBackupAt ? `zuletzt ${relativeDay(settings.lastAutoBackupAt)}` : 'noch keine'}`
              }
            >
              <span className={`text-sm font-semibold ${settings.autoBackupError ? 'text-danger' : 'text-success'}`}>{settings.autoBackupError ? 'Fehler' : 'Aktiv'}</span>
            </Row>
          )}
          <Row label="Backup einspielen" hint="Ersetzt alle Daten auf diesem Gerät">
            <button onClick={() => fileInput.current?.click()} className="h-11 rounded-lg bg-surface-2 px-4 font-semibold">
              Datei wählen
            </button>
            <input
              ref={fileInput}
              type="file"
              className="hidden"
              onChange={(e) => {
                void onFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </Row>
          <Row label="Trainings als CSV" hint="Alle Sätze für Excel/Numbers">
            <button onClick={() => void doExport('csv')} className="h-11 rounded-lg bg-surface-2 px-4 font-semibold">
              Exportieren
            </button>
          </Row>
          <Row label="Bericht als PDF" hint="Letzte 30 Tage – z. B. per WhatsApp teilen">
            <button onClick={() => void doExport('pdf')} className="h-11 rounded-lg bg-surface-2 px-4 font-semibold">
              Teilen
            </button>
          </Row>
          <p className="px-4 py-3 text-xs text-muted">
            Deine Daten liegen nur auf diesem Gerät. Sichere sie regelmäßig und speichere die Datei in der Cloud
            (Google Drive, iCloud, WhatsApp an dich selbst) – besonders vor einem Handywechsel.
          </p>
        </Group>

        <Group title="Hilfe">
          <Row label="Rundgang durch die App" hint="Zeigt noch einmal alle Bereiche und Funktionen">
            <button
              onClick={() => {
                startTutorial()
                navigate('/')
              }}
              className="h-11 rounded-lg bg-surface-2 px-4 font-semibold"
            >
              Starten
            </button>
          </Row>
        </Group>

        <Group title="Info">
          <Row label="Version" hint={__APP_VERSION__}>
            <button onClick={() => setNewsOpen(true)} className="h-11 rounded-lg bg-surface-2 px-4 font-semibold">
              Was ist neu?
            </button>
          </Row>
          <Row label="Plattform">
            <span className="text-muted">
              {PLATFORM_LABEL[kind]}
              {kind !== 'android' && (isStandalone() ? ' · installiert' : ' · im Browser')}
            </span>
          </Row>
          {kind !== 'android' && (
            <Row label="Dauerhafter Speicher" hint="Schützt deine Daten vor automatischem Löschen">
              <span className={persisted ? 'text-success' : 'text-warn'}>
                {persisted === null ? '–' : persisted ? 'Aktiv' : 'Nicht aktiv'}
              </span>
            </Row>
          )}
        </Group>
      </div>
      <WhatsNewSheet notes={latestNotes(__APP_VERSION__)} open={newsOpen} onClose={() => setNewsOpen(false)} />
      <ConfirmSheet
        open={!!pending}
        title="Backup einspielen?"
        text={
          pending
            ? `Backup vom ${new Date(pending.exportedAt).toLocaleDateString('de-DE')}: ${backupCounts(pending).workouts} Trainings, ${backupCounts(pending).plans} Pläne. Alle aktuellen Daten auf diesem Gerät werden ersetzt.`
            : ''
        }
        confirmLabel="Einspielen"
        danger
        onClose={() => setPending(null)}
        onConfirm={async () => {
          if (!pending) return
          try {
            // Android: aktuellen Stand vorher sichern – so ist ein Versehen rückgängig zu machen
            const safety = await saveBeforeRestore().catch(() => null)
            if (safety === null) {
              toast('Sicherung des aktuellen Stands fehlgeschlagen – nichts eingespielt')
              return
            }
            await restoreBackup(pending)
            toast(safety ? `Backup eingespielt – alter Stand liegt in Dokumente/${AUTO_BACKUP_DIR}` : 'Backup eingespielt')
          } catch {
            toast('Einspielen fehlgeschlagen – deine Daten sind unverändert')
          }
        }}
      />
    </>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-sm font-medium text-muted">{title}</h2>
      <div className="divide-y divide-border rounded-2xl bg-surface">{children}</div>
    </section>
  )
}

/** `stacked`: breite Auswahl unter statt neben den Text setzen */
function Row({ label, hint, stacked = false, children }: { label: string; hint?: string; stacked?: boolean; children: ReactNode }) {
  return (
    <div className={`flex min-h-14 px-4 ${stacked ? 'flex-col gap-2 py-3' : 'items-center gap-3 py-2'}`}>
      <div className="flex-1">
        <div>{label}</div>
        {hint && <div className="text-xs text-muted">{hint}</div>}
      </div>
      {children}
    </div>
  )
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-14 rounded-full transition ${checked ? 'bg-accent' : 'bg-surface-2'}`}
    >
      <span
        className={`absolute top-1 size-6 rounded-full bg-text transition-all ${checked ? 'left-7' : 'left-1'}`}
      />
    </button>
  )
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T
  options: [T, string][]
  onChange: (v: T) => void
}) {
  return (
    <div className="flex rounded-lg bg-surface-2 p-1">
      {options.map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={`h-11 min-w-12 flex-1 rounded-md px-3 text-sm font-medium ${value === v ? 'bg-accent text-bg' : 'text-muted'}`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

function SecondsStepper({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-1">
      <button
        className="size-11 rounded-lg bg-surface-2 text-xl"
        aria-label="15 Sekunden weniger"
        onClick={() => onChange(Math.max(15, value - 15))}
      >
        −
      </button>
      <span className="w-14 text-center font-semibold tabular-nums">{formatRest(value)}</span>
      <button
        className="size-11 rounded-lg bg-surface-2 text-xl"
        aria-label="15 Sekunden mehr"
        onClick={() => onChange(Math.min(600, value + 15))}
      >
        +
      </button>
    </div>
  )
}

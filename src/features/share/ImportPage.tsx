import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, ClipboardPaste, FileUp, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { toast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import { buildClaudePrompt, isTextPlan, parseMarkdownPlan, type MdPlan } from '@/domain/markdownImport'
import { FileTooLargeError, readTextFile } from '@/lib/file'
import { ImportError, importPlan, parseImport, previewImport, type ImportMode, type ImportPreview } from '@/domain/shareFormat'
import { copyText, readClipboardText } from '@/platform/share'
import { TextImportView } from './TextImportView'

/** Kann von außen (Android „Öffnen mit SzaneGym“) mit Inhalt aufgerufen werden: navigate('/import', { state: { text } }) */
export interface ImportLocationState {
  text?: string
}

export function ImportPage() {
  const navigate = useNavigate()
  const location = useLocation()
  const incoming = (location.state as ImportLocationState | null)?.text
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [textPlan, setTextPlan] = useState<MdPlan | null>(null)
  const exercises = useLiveQuery(() => db.exercises.toArray(), [])
  const [mode, setMode] = useState<ImportMode>('update')
  const [busy, setBusy] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const analyse = async (input: string) => {
    setError(null)
    setPreview(null)
    setTextPlan(null)
    try {
      if (isTextPlan(input)) {
        const parsed = parseMarkdownPlan(input)
        if (parsed.days.length === 0) {
          setError('Im Text wurde kein Trainingsplan erkannt. Erwartet werden Übungen mit Sätzen und Wiederholungen, z. B. als Tabelle oder Liste („Bankdrücken – 3 × 8–12“). Tipp: Mit „Prompt für Claude kopieren“ liefert Claude den Plan im passenden Format.')
          return
        }
        setTextPlan(parsed)
        return
      }
      const p = await previewImport(parseImport(input))
      setPreview(p)
      setMode(p.existing ? 'update' : 'copy')
    } catch (err) {
      setError(err instanceof ImportError ? err.message : 'Der Inhalt konnte nicht gelesen werden.')
    }
  }

  useEffect(() => {
    if (incoming) void analyse(incoming)
  // oxlint-disable-next-line react/exhaustive-effect-dependencies -- nur neu analysieren, wenn ein neuer Inhalt ankommt
  }, [incoming])

  const onFile = async (file: File | undefined) => {
    if (!file) return
    try {
      await analyse(await readTextFile(file, 2))
    } catch (err) {
      setError(err instanceof FileTooLargeError ? err.message : 'Datei konnte nicht gelesen werden')
    }
  }

  const doImport = async () => {
    if (!preview) return
    setBusy(true)
    try {
      const plan = await importPlan(preview.file, mode)
      toast(mode === 'update' && preview.existing ? 'Plan aktualisiert' : `„${plan.name}“ importiert`)
      navigate(`/plans/${plan.id}`, { replace: true })
    } catch {
      setError('Import fehlgeschlagen – es wurde nichts verändert.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Plan importieren" backTo="/plans" />
      <div className="mx-auto max-w-lg space-y-4 px-4 pb-8">
        {!preview && !textPlan && (
          <>
            <section className="rounded-2xl bg-surface p-4">
              <h2 className="mb-1 font-semibold">Code oder Text einfügen</h2>
              <p className="mb-3 text-sm text-muted">Einen Code aus WhatsApp („SZANEGYM:…“ lange drücken → Kopieren) oder einen Plan als Text einfügen, z. B. von Claude.</p>
              <textarea
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="SZANEGYM:… oder Plan als Text"
                rows={3}
                className="mb-3 w-full rounded-xl bg-surface-2 p-3 font-mono text-sm outline-none"
              />
              <div className="flex gap-2">
                <button
                  onClick={async () => {
                    const text = await readClipboardText()
                    if (!text) {
                      toast('Zwischenablage leer oder nicht erlaubt – bitte lange ins Feld drücken und „Einfügen“ wählen', 'error')
                      return
                    }
                    setCode(text)
                    void analyse(text)
                  }}
                  className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-surface-2 font-medium"
                >
                  <ClipboardPaste className="size-5" /> Einfügen
                </button>
                <button
                  disabled={!code.trim()}
                  onClick={() => void analyse(code)}
                  className="h-12 flex-1 rounded-xl bg-accent font-semibold text-bg disabled:opacity-40"
                >
                  Prüfen
                </button>
              </div>
            </section>

            <section className="rounded-2xl bg-surface p-4">
              <h2 className="mb-1 font-semibold">Datei wählen</h2>
              <p className="mb-3 text-sm text-muted">
                Eine <span className="font-mono">.szanegym</span>-Datei oder ein Plan als <span className="font-mono">.md</span>-/<span className="font-mono">.txt</span>-Datei, z. B. aus „Downloads“ oder „Dateien“ (iPhone: in WhatsApp Datei → Teilen → „In Dateien sichern“).
              </p>
              <input ref={fileInput} type="file" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
              <button
                onClick={() => fileInput.current?.click()}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-surface-2 font-medium"
              >
                <FileUp className="size-5" /> Datei auswählen
              </button>
            </section>

            <section className="rounded-2xl bg-surface p-4">
              <h2 className="mb-1 font-semibold">Plan mit Claude erstellen</h2>
              <p className="mb-3 text-sm text-muted">
                Kopiere den Prompt, füge ihn in Claude ein und trage deine Wünsche ein (Ziel, Tage pro Woche, Geräte). Die Antwort kopierst du und fügst sie oben ein – die Übungen werden automatisch zugeordnet.
              </p>
              <button
                disabled={!exercises}
                onClick={() => {
                  const names = (exercises ?? []).filter((e) => !e.archivedAt).map((e) => e.name).sort((a, b) => a.localeCompare(b, 'de'))
                  void copyText(buildClaudePrompt(names)).then(() => toast('Prompt kopiert – jetzt in Claude einfügen'))
                }}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-surface-2 font-medium text-accent disabled:opacity-50"
              >
                <Sparkles className="size-5" /> Prompt für Claude kopieren
              </button>
            </section>
          </>
        )}

        {textPlan && (
          <TextImportView
            plan={textPlan}
            onCancel={() => {
              setTextPlan(null)
              setCode('')
              if (incoming) navigate('/import', { replace: true, state: null })
            }}
          />
        )}

        {error && (
          <div className="flex gap-3 rounded-2xl border border-warn/40 bg-warn/10 p-4 text-sm">
            <AlertTriangle className="size-5 shrink-0 text-warn" />
            <span>{error}</span>
          </div>
        )}

        {preview && (
          <section className="rounded-2xl bg-surface p-4">
            <div className="mb-1 text-sm text-muted">{preview.file.author ? `Plan von ${preview.file.author}` : 'Plan'}</div>
            <h2 className="mb-1 text-xl font-bold">{preview.file.plan.name}</h2>
            <p className="mb-3 text-sm text-muted">
              {preview.dayCount} Trainingstage · {preview.exerciseCount} Übungen
            </p>
            <ul className="mb-4 space-y-1 text-sm">
              {preview.file.plan.days.map((d, i) => (
                <li key={i} className="flex justify-between rounded-lg bg-surface-2 px-3 py-2">
                  <span>{d.name}</span>
                  <span className="text-muted">{d.exercises.length} Übungen</span>
                </li>
              ))}
            </ul>
            {preview.newExercises.length > 0 && (
              <p className="mb-4 text-sm text-muted">Neue Übungen werden angelegt: {preview.newExercises.join(', ')}</p>
            )}

            {preview.existing && (
              <div className="mb-4 space-y-2">
                <p className="text-sm">Diesen Plan hast du schon („{preview.existing.name}“).</p>
                <ModeOption active={mode === 'update'} onClick={() => setMode('update')} title="Aktualisieren" text="Ersetzt Tage und Übungen deines Plans" />
                <ModeOption active={mode === 'copy'} onClick={() => setMode('copy')} title="Als Kopie importieren" text="Dein Plan bleibt unverändert" />
              </div>
            )}

            <div className="flex gap-2">
              <button
                onClick={() => {
                  setPreview(null)
                  setCode('')
                  if (incoming) navigate('/import', { replace: true, state: null })
                }}
                className="h-14 flex-1 rounded-2xl border border-border bg-surface-2 font-semibold"
              >
                Abbrechen
              </button>
              <button disabled={busy} onClick={() => void doImport()} className="h-14 flex-1 rounded-2xl bg-accent font-semibold text-bg disabled:opacity-50">
                Importieren
              </button>
            </div>
          </section>
        )}
      </div>
    </>
  )
}

function ModeOption({ active, onClick, title, text }: { active: boolean; onClick: () => void; title: string; text: string }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${active ? 'border-accent bg-accent/10' : 'border-border bg-surface-2'}`}>
      <span className={`size-5 shrink-0 rounded-full border-2 ${active ? 'border-accent bg-accent' : 'border-muted'}`} />
      <span>
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
    </button>
  )
}

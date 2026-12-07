import { FileText, FileType2, MessageSquareText, QrCode } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { useSettings } from '@/db/settings'
import {
  encodePlanCode,
  exportPlan,
  planFileName,
  planFileToJson,
  planToReadableText,
  type PlanFile,
} from '@/domain/shareFormat'
import { platformKind } from '@/platform'
import { shareBytes, shareFile, shareText, type ShareResult } from '@/platform/share'
import { planToPdfLines } from '@/domain/exportData'
import { buildPdf } from '@/domain/pdf'

interface Prepared {
  file: PlanFile
  json: string
  code: string
  text: string
  fileName: string
  pdf: Uint8Array
}

export function ShareSheet({ planId, open, onClose }: { planId: string; open: boolean; onClose: () => void }) {
  const settings = useSettings()
  const [includeWeights, setIncludeWeights] = useState(false)
  const [prepared, setPrepared] = useState<Prepared | null>(null)

  // Inhalte vorab berechnen, damit der Klick direkt teilen kann (Pflicht auf dem iPhone)
  useEffect(() => {
    if (!open) return
    let cancelled = false
    void exportPlan(planId, { includeWeights }).then((file) => {
      if (cancelled) return
      setPrepared({
        file,
        json: planFileToJson(file),
        code: encodePlanCode(file),
        text: planToReadableText(file),
        fileName: planFileName(file),
        pdf: buildPdf(planToPdfLines(file), file.plan.name),
      })
    })
    return () => {
      cancelled = true
    }
  }, [open, planId, includeWeights])

  const report = (r: ShareResult) => {
    if (r === 'copied') toast('In die Zwischenablage kopiert – jetzt in WhatsApp einfügen')
    else if (r === 'downloaded') toast('Datei gespeichert – über „Dateien“ teilen')
    else if (r === 'shared') onClose()
  }
  const run = (fn: () => Promise<ShareResult>) => fn().then(report).catch(() => toast('Teilen hat nicht geklappt', 'error'))

  const kind = platformKind()

  return (
    <Sheet open={open} onClose={onClose} title="Plan teilen">
      {!settings?.userName && (
        <p className="mb-4 rounded-xl bg-surface-2 p-3 text-sm text-muted">
          Tipp: Trag in den Einstellungen deinen Namen ein – dann sieht dein Partner, von wem der Plan kommt.
        </p>
      )}

      <label className="mb-5 flex min-h-14 items-center gap-3 rounded-xl bg-surface-2 px-4">
        <div className="flex-1">
          <div className="font-medium">Gewichte mitsenden</div>
          <div className="text-xs text-muted">Aus: Dein Partner trainiert mit eigenen Gewichten</div>
        </div>
        <input type="checkbox" checked={includeWeights} onChange={(e) => setIncludeWeights(e.target.checked)} className="size-6 accent-[var(--color-accent)]" />
      </label>

      <div className="space-y-2">
        <ShareOption
          icon={FileText}
          title="Als Datei senden"
          text={kind === 'android' ? 'Empfohlen – Empfänger mit Android öffnet sie direkt in SzaneGym' : 'Empfänger mit Android öffnet sie direkt in SzaneGym'}
          disabled={!prepared}
          onClick={() => prepared && void run(() => shareFile(prepared.fileName, prepared.json, prepared.file.plan.name))}
        />
        <ShareOption
          icon={QrCode}
          title="Als Code senden"
          text="Empfohlen fürs iPhone – Nachricht kopieren und in SzaneGym einfügen"
          disabled={!prepared}
          onClick={() => prepared && void run(() => shareText(prepared.code, prepared.file.plan.name))}
        />
        <ShareOption
          icon={MessageSquareText}
          title="Als lesbaren Text senden"
          text="Übersicht zum Anschauen – ohne App lesbar"
          disabled={!prepared}
          onClick={() => prepared && void run(() => shareText(prepared.text, prepared.file.plan.name))}
        />
        <ShareOption
          icon={FileType2}
          title="Als PDF senden"
          text="Zum Ansehen und Ausdrucken – für alle lesbar, ohne App"
          disabled={!prepared}
          onClick={() => prepared && void run(() => shareBytes(prepared.fileName.replace(/.[^.]+$/, '') + '.pdf', prepared.pdf, 'application/pdf', prepared.file.plan.name))}
        />
      </div>
    </Sheet>
  )
}

function ShareOption({
  icon: Icon,
  title,
  text,
  disabled,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>
  title: string
  text: string
  disabled: boolean
  onClick: () => void
}) {
  return (
    <button disabled={disabled} onClick={onClick} className="flex w-full items-center gap-4 rounded-2xl bg-surface-2 p-4 text-left active:bg-border disabled:opacity-50">
      <Icon className="size-7 shrink-0 text-accent" />
      <div>
        <div className="font-semibold">{title}</div>
        <div className="text-sm text-muted">{text}</div>
      </div>
    </button>
  )
}

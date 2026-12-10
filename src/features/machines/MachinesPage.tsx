import { useLiveQuery } from 'dexie-react-hooks'
import { BadgeCheck, ChevronRight, Cloud, Download, Plus, Search, Share2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { PageHeader, headerButton } from '@/components/ui/PageHeader'
import { ConfirmSheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import { addCatalogMachine, addCustomMachine, deleteMachine, importMachines, loadCatalog, refreshCatalog, type CatalogEntry, type MachineCatalog } from '@/db/machines'
import type { Machine } from '@/db/types'
import { buildMachinesFile, machineFileName, MachinesFileError, parseMachinesFile } from '@/domain/machineShare'
import { formatNumber } from '@/lib/format'
import { shareFile } from '@/platform/share'
import { MachineSheet } from './MachineSheet'

const KIND_LABELS: Record<Machine['kind'], string> = { selectorized: 'Stapel', plate_loaded: 'Scheiben', other: 'Sonstiges' }

function weightsSummary(m: Machine): string {
  if (m.weights.length === 0) return 'Stufen fehlen noch'
  return `${formatNumber(m.weights[0]!)}–${formatNumber(m.weights[m.weights.length - 1]!)} kg · ${m.weights.length} Stufen`
}

function removeText(m: Machine, planUses: number): string {
  const parts = [`„${m.name}“ wird aus „Meine Geräte“ entfernt.`]
  if (m.weights.length) parts.push(`Die ${m.weights.length} erfassten Stufen gehen verloren.`)
  if (planUses) parts.push(`${planUses} Planübung${planUses === 1 ? '' : 'en'} verlier${planUses === 1 ? 't' : 'en'} die Zuordnung und nutzen wieder den freien Gewichtsschritt.`)
  if (m.catalogKey) parts.push('Du kannst es jederzeit wieder aus dem Katalog hinzufügen.')
  parts.push('Trainings und Verlauf bleiben unverändert.')
  return parts.join(' ')
}

/** Gerätekatalog: eigene Geräte mit ihren echten Gewichtsstufen + Online-Katalog (z. B. Hammer Strength) */
export function MachinesPage() {
  const mine = useLiveQuery(() => db.machines.orderBy('name').toArray(), [])
  const [catalog, setCatalog] = useState<MachineCatalog>(() => loadCatalog())
  const [query, setQuery] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Machine | null>(null)
  // Wie viele Planübungen nutzen welches Gerät?
  const usage = useLiveQuery(async () => {
    const counts = new Map<string, number>()
    await db.planExercises.each((pe) => pe.machineId && counts.set(pe.machineId, (counts.get(pe.machineId) ?? 0) + 1))
    return counts
  }, [])
  const [status, setStatus] = useState<{ busy: boolean; text?: string }>({ busy: false })

  const q = query.trim().toLowerCase()
  const match = (s: string) => !q || s.toLowerCase().includes(q)
  const added = new Set((mine ?? []).map((m) => m.catalogKey))
  const mineShown = (mine ?? []).filter((m) => match(`${m.name} ${m.brand} ${m.series ?? ''}`))
  const catalogShown = useMemo(
    // oxlint-disable-next-line react/memo-dependencies -- match() hängt nur von q ab
    () => catalog.machines.filter((c) => !added.has(c.key) && match(`${c.name} ${c.brand} ${c.series ?? ''}`)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, mine, q],
  )

  const refresh = async () => {
    setStatus({ busy: true })
    try {
      const next = await refreshCatalog()
      setCatalog(next)
      setStatus({ busy: false, text: `Katalog aktualisiert (${next.machines.length} Geräte).` })
    } catch {
      setStatus({ busy: false, text: 'Keine Verbindung – der gespeicherte Katalog bleibt aktiv.' })
    }
  }

  // Hinzufügen bleibt in der Liste: das Gerät wandert nach „Meine Geräte“, die Stufen erfasst du danach per Antippen
  const shareAll = async () => {
    const list = (mine ?? []).filter((m) => m.weights.length > 0)
    if (list.length === 0) return toast('Noch keine Geräte mit Stufen zum Teilen')
    try {
      const res = await shareFile(machineFileName(), JSON.stringify(buildMachinesFile(list)), 'SzaneGym Geräte-Stufen')
      if (res !== 'cancelled') toast(res === 'downloaded' ? 'Datei heruntergeladen' : 'Geräte-Stufen geteilt')
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Teilen fehlgeschlagen')
    }
  }
  const importFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const r = await importMachines(parseMachinesFile(await file.text()))
      toast(`Importiert: ${r.added} neu, ${r.filled} Stufen ergänzt, ${r.kept} unverändert`)
    } catch (err) {
      toast(err instanceof MachinesFileError ? err.message : 'Datei konnte nicht gelesen werden')
    }
  }
  const add = async (entry: CatalogEntry) => {
    await addCatalogMachine(entry)
    toast(`„${entry.name}“ zu „Meine Geräte“ hinzugefügt – tippe es an, um die Stufen einzutragen`)
  }
  const addOwn = async () => setOpenId((await addCustomMachine(query.trim() || 'Neues Gerät')).id)

  return (
    <>
      <PageHeader
        title="Geräte"
        backTo="/exercises"
        action={
          <button onClick={() => void refresh()} disabled={status.busy} className={headerButton} aria-label="Katalog online aktualisieren">
            <Cloud className={`size-5 ${status.busy ? 'animate-pulse' : ''}`} />
          </button>
        }
      />
      <div className="space-y-4 px-4 pb-6">
        <p className="text-[12px] text-muted">
          Erfasse die echten Gewichtsstufen deiner Geräte (z. B. 40 → 50 → 60 → 70 kg). Ist ein Gerät einer Planübung zugeordnet, springt der Vorschlag auf die nächste echte Stufe.
        </p>

        <label className="flex h-11 items-center gap-2 rounded-xl bg-surface px-3">
          <Search className="size-4 text-muted" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Gerät suchen" aria-label="Gerät suchen" className="h-full min-w-0 flex-1 bg-transparent text-base outline-none" />
        </label>
        <div className="flex gap-2">
          <button onClick={() => void shareAll()} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl bg-surface text-[13px] font-semibold text-muted active:bg-surface-2">
            <Share2 className="size-4" /> Stufen teilen
          </button>
          <label className="flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-surface text-[13px] font-semibold text-muted active:bg-surface-2">
            <Download className="size-4" /> Stufen importieren
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                void importFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
        </div>
        {status.text && (
          <p role="status" className="text-[12px] text-muted">
            {status.text}
          </p>
        )}

        <section aria-label="Meine Geräte" className="space-y-1.5">
          <h2 className="text-[11px] font-bold tracking-wider text-muted">MEINE GERÄTE</h2>
          {mineShown.length === 0 ? (
            <p className="rounded-2xl bg-surface px-3.5 py-3 text-[13px] text-muted">{mine?.length ? 'Kein Treffer.' : 'Noch keine Geräte – wähle unten eins aus dem Katalog.'}</p>
          ) : (
            mineShown.map((m) => (
              <div key={m.id} className="flex items-stretch overflow-hidden rounded-2xl bg-surface">
                <button onClick={() => setOpenId(m.id)} className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-left active:bg-surface-2">
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-[15px] font-semibold">
                      <span className="truncate">{m.name}</span>
                      {m.certified && <BadgeCheck aria-label="Zertifiziert: Stufen geprüft" className="size-4 shrink-0 text-accent" />}
                    </span>
                    <span className="block truncate text-[11px] text-muted">
                      {[m.brand, m.series, KIND_LABELS[m.kind]].filter(Boolean).join(' · ')} · <span className={m.weights.length ? '' : 'text-warn'}>{weightsSummary(m)}</span>
                      {m.seatHeight ? ` · Sitz ${m.seatHeight}` : ''}
                    </span>
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-muted" />
                </button>
                <button
                  onClick={() => setRemoving(m)}
                  aria-label={`${m.name} entfernen`}
                  className="flex w-12 shrink-0 items-center justify-center border-l border-border text-muted active:bg-surface-2"
                >
                  <X className="size-5" />
                </button>
              </div>
            ))
          )}
          <button onClick={() => void addOwn()} className="flex h-11 w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-border text-sm font-semibold text-muted">
            <Plus className="size-4" /> Eigenes Gerät anlegen
          </button>
        </section>

        <section aria-label="Katalog" className="space-y-1.5">
          <h2 className="text-[11px] font-bold tracking-wider text-muted">KATALOG · {catalog.machines.length} GERÄTE</h2>
          {catalogShown.map((c) => (
            <button key={c.key} onClick={() => void add(c)} className="flex w-full items-center gap-3 rounded-2xl bg-surface px-3.5 py-3 text-left active:bg-surface-2">
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1 text-[15px] font-semibold">
                  <span className="truncate">{c.name}</span>
                  {c.certified && <BadgeCheck aria-label="Zertifiziert: Stufen geprüft" className="size-4 shrink-0 text-accent" />}
                </span>
                <span className="block truncate text-[11px] text-muted">{[c.brand, c.series, KIND_LABELS[c.kind]].filter(Boolean).join(' · ')}</span>
              </span>
              <Plus className="size-5 shrink-0 text-accent" />
            </button>
          ))}
          {catalogShown.length === 0 && <p className="rounded-2xl bg-surface px-3.5 py-3 text-[13px] text-muted">Keine weiteren Katalog-Geräte.</p>}
        </section>
      </div>
      <MachineSheet machineId={openId} onClose={() => setOpenId(null)} />
      <ConfirmSheet
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="Gerät entfernen?"
        text={removing ? removeText(removing, usage?.get(removing.id) ?? 0) : ''}
        confirmLabel="Entfernen"
        danger
        onConfirm={() => {
          if (!removing) return
          void deleteMachine(removing.id)
          toast(`„${removing.name}“ entfernt`)
        }}
      />
    </>
  )
}

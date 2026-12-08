import { useLiveQuery } from 'dexie-react-hooks'
import { AlertTriangle, Check, ChevronRight, CirclePlus, SkipForward } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router'
import { Sheet } from '@/components/ui/Sheet'
import { toast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import { useSettings } from '@/db/settings'
import { EQUIPMENT, MUSCLES, type Equipment, type Exercise, type Muscle } from '@/db/types'
import {
  buildPlanFile,
  DEFAULT_REPS,
  DEFAULT_SETS,
  guessEquipment,
  guessMuscle,
  matchExercise,
  nameTokens,
  normalizedName,
  type ExerciseMatch,
  type MdExercise,
  type MdPlan,
  type Resolution,
} from '@/domain/markdownImport'
import { importPlan } from '@/domain/shareFormat'
import { EQUIPMENT_LABELS, MUSCLE_LABELS } from '@/lib/labels'

type Draft = Resolution | { kind: 'unresolved' }

const fmtRest = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/** Vorschau eines Text-Plans (z. B. von Claude): Übungen prüfen/zuordnen, dann importieren */
export function TextImportView({ plan, onCancel }: { plan: MdPlan; onCancel: () => void }) {
  const navigate = useNavigate()
  const settings = useSettings()
  const catalog = useLiveQuery(() => db.exercises.toArray(), [])
  const [planName, setPlanName] = useState(plan.name)
  const [overrides, setOverrides] = useState<Map<string, Draft>>(new Map())
  const [editKey, setEditKey] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Jeder Name nur einmal (Groß-/Kleinschreibung, Schreibweise egal)
  const names = useMemo(() => {
    const map = new Map<string, string>()
    for (const d of plan.days) for (const e of d.exercises) if (!map.has(normalizedName(e.rawName))) map.set(normalizedName(e.rawName), e.rawName)
    return map
  }, [plan])

  const matches = useMemo(() => new Map([...names].map(([key, raw]) => [key, matchExercise(raw, catalog ?? [])] as const)), [names, catalog])

  if (!catalog || !settings) return null
  const byId = new Map(catalog.map((e) => [e.id, e]))

  const initial = (key: string, raw: string): Draft => {
    const m = matches.get(key)!
    if (m.best) return { kind: 'existing', exerciseId: m.best.id }
    const muscle = guessMuscle(raw)
    return muscle ? { kind: 'new', name: raw, muscle, equipment: guessEquipment(raw) } : { kind: 'unresolved' }
  }
  const draftOf = (key: string): Draft => overrides.get(key) ?? initial(key, names.get(key)!)
  const setDraft = (key: string, d: Draft) => setOverrides(new Map(overrides).set(key, d))

  const keys = [...names.keys()]
  const unresolved = keys.filter((k) => draftOf(k).kind === 'unresolved').length
  const toCheck = keys.filter((k) => draftOf(k).kind === 'existing' && matches.get(k)!.status !== 'exact' && !overrides.has(k)).length
  const created = keys.filter((k) => draftOf(k).kind === 'new').length
  const used = plan.days.reduce((n, d) => n + d.exercises.filter((e) => draftOf(normalizedName(e.rawName)).kind !== 'skip').length, 0)

  const resolve = (raw: string): Resolution => {
    const d = draftOf(normalizedName(raw))
    return d.kind === 'unresolved' ? { kind: 'skip' } : d
  }

  const doImport = async () => {
    setBusy(true)
    setError(null)
    try {
      const file = buildPlanFile(plan, planName, resolve, catalog, settings)
      if (file.plan.days.length === 0) {
        setError('Es ist keine Übung übrig, die importiert werden könnte.')
        return
      }
      const imported = await importPlan(file, 'copy')
      toast(`„${imported.name}“ importiert`)
      navigate(`/plans/${imported.id}`, { replace: true })
    } catch {
      setError('Import fehlgeschlagen – es wurde nichts verändert.')
    } finally {
      setBusy(false)
    }
  }

  const label = (key: string): { text: string; tone: string; icon: 'ok' | 'check' | 'new' | 'bad' | 'skip' } => {
    const d = draftOf(key)
    if (d.kind === 'skip') return { text: 'Wird übersprungen', tone: 'text-muted', icon: 'skip' }
    if (d.kind === 'unresolved') return { text: 'Bitte zuordnen', tone: 'text-danger', icon: 'bad' }
    if (d.kind === 'new') return { text: `Neu: ${d.name} (${MUSCLE_LABELS[d.muscle]})`, tone: 'text-accent', icon: 'new' }
    const name = byId.get(d.exerciseId)?.name ?? '?'
    const sure = overrides.has(key) || matches.get(key)!.status === 'exact'
    return { text: name, tone: sure ? 'text-text' : 'text-warn', icon: sure ? 'ok' : 'check' }
  }

  const effective = (e: MdExercise) => {
    const sets = e.sets ?? DEFAULT_SETS
    const reps = e.repMin != null ? (e.repMin === e.repMax ? `${e.repMin}` : `${e.repMin}–${e.repMax}`) : `${DEFAULT_REPS[0]}–${DEFAULT_REPS[1]}`
    return [`${sets} × ${reps}`, e.restSeconds != null ? fmtRest(e.restSeconds) : null, e.weight != null ? `${String(e.weight).replace('.', ',')} kg` : null].filter(Boolean).join(' · ')
  }

  return (
    <section className="space-y-4 rounded-2xl bg-surface p-4">
      <div>
        <label className="mb-1 block text-xs font-bold tracking-wider text-muted uppercase" htmlFor="plan-name">
          Name des Plans
        </label>
        <input id="plan-name" value={planName} onChange={(e) => setPlanName(e.target.value)} maxLength={120} className="h-12 w-full rounded-xl bg-surface-2 px-3 text-base font-semibold outline-none" />
      </div>

      <p className="text-sm text-muted">
        {plan.days.length} {plan.days.length === 1 ? 'Trainingstag' : 'Trainingstage'} · {used} Übungen
        {toCheck > 0 && <span className="text-warn"> · {toCheck} bitte prüfen</span>}
        {created > 0 && <span> · {created} neu</span>}
      </p>

      {unresolved > 0 && (
        <div className="flex gap-3 rounded-2xl border border-danger/40 bg-danger/10 p-3 text-sm">
          <AlertTriangle className="size-5 shrink-0 text-danger" />
          <span>
            {unresolved} {unresolved === 1 ? 'Übung ist' : 'Übungen sind'} noch nicht zugeordnet. Tippe darauf: wähle eine vorhandene Übung, lege sie neu an oder überspringe sie.
          </span>
        </div>
      )}

      {plan.days.map((day, i) => (
        <div key={i}>
          <h3 className="mb-1.5 px-1 text-sm font-semibold">{day.name}</h3>
          <ul className="space-y-1.5">
            {day.exercises.map((e, j) => {
              const key = normalizedName(e.rawName)
              const l = label(key)
              return (
                <li key={j}>
                  <button onClick={() => setEditKey(key)} className="flex w-full items-center gap-2.5 rounded-xl bg-surface-2 px-3 py-2.5 text-left">
                    <span className={`flex size-6 shrink-0 items-center justify-center rounded-full ${l.icon === 'ok' ? 'bg-accent/15 text-accent' : l.icon === 'check' ? 'bg-warn/15 text-warn' : l.icon === 'new' ? 'bg-accent/15 text-accent' : l.icon === 'bad' ? 'bg-danger/15 text-danger' : 'bg-border text-muted'}`}>
                      {l.icon === 'ok' ? <Check className="size-4" /> : l.icon === 'new' ? <CirclePlus className="size-4" /> : l.icon === 'skip' ? <SkipForward className="size-4" /> : <AlertTriangle className="size-4" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block truncate text-sm font-semibold ${l.tone} ${l.icon === 'skip' ? 'line-through' : ''}`}>{l.text}</span>
                      <span className="block truncate text-xs text-muted">
                        {normalizedName(e.rawName) !== normalizedName(l.text) && <>„{e.rawName}“ · </>}
                        {effective(e)}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted" />
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ))}

      <p className="text-xs text-muted">Fehlende Angaben (Sätze, Wdh., Pause) bekommen Standardwerte. Gewichte kannst du danach im Plan anpassen. Der Plan wird als neuer, eigener Plan angelegt.</p>

      {error && <p className="text-sm text-danger">{error}</p>}

      <div className="flex gap-2">
        <button onClick={onCancel} className="h-14 flex-1 rounded-2xl border border-border bg-surface-2 font-semibold">
          Abbrechen
        </button>
        <button disabled={busy || unresolved > 0 || used === 0} onClick={() => void doImport()} className="h-14 flex-1 rounded-2xl bg-accent font-semibold text-bg disabled:opacity-40">
          Importieren
        </button>
      </div>

      <ResolveSheet
        rawName={editKey ? names.get(editKey) ?? '' : ''}
        open={editKey != null}
        match={editKey ? matches.get(editKey) : undefined}
        catalog={catalog}
        current={editKey ? draftOf(editKey) : undefined}
        onClose={() => setEditKey(null)}
        onPick={(d) => {
          if (editKey) setDraft(editKey, d)
          setEditKey(null)
        }}
      />
    </section>
  )
}

function ResolveSheet({
  rawName,
  open,
  match,
  catalog,
  current,
  onClose,
  onPick,
}: {
  rawName: string
  open: boolean
  match?: ExerciseMatch
  catalog: Exercise[]
  current?: Draft
  onClose: () => void
  onPick: (d: Draft) => void
}) {
  const [query, setQuery] = useState('')
  const [newName, setNewName] = useState('')
  const [muscle, setMuscle] = useState<Muscle | ''>('')
  const [equipment, setEquipment] = useState<Equipment>('machine')
  const [shownFor, setShownFor] = useState<string | null>(null)

  // Beim Öffnen für eine andere Übung zurücksetzen
  if (open && shownFor !== rawName) {
    setShownFor(rawName)
    setQuery('')
    setNewName(current?.kind === 'new' ? current.name : rawName)
    setMuscle(current?.kind === 'new' ? current.muscle : guessMuscle(rawName) ?? '')
    setEquipment(current?.kind === 'new' ? current.equipment : guessEquipment(rawName))
  }
  if (!open && shownFor !== null) setShownFor(null)

  const words = nameTokens(query)
  const list = query.trim()
    ? catalog.filter((e) => !e.archivedAt && words.every((w) => nameTokens(`${e.name} ${MUSCLE_LABELS[e.primaryMuscle]}`).some((t) => t.startsWith(w)))).slice(0, 30)
    : (match?.candidates ?? [])

  return (
    <Sheet open={open} onClose={onClose} title={`„${rawName}“`}>
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Vorhandene Übung suchen"
        className="mb-3 h-12 w-full rounded-xl bg-surface-2 px-3 text-base outline-none placeholder:text-muted"
      />
      <div className="mb-1 text-[11px] font-bold tracking-wider text-muted uppercase">{query.trim() ? 'Treffer' : 'Vorschläge'}</div>
      {list.length === 0 ? (
        <p className="mb-3 text-sm text-muted">Keine passende Übung gefunden.</p>
      ) : (
        <ul className="mb-4 overflow-hidden rounded-xl bg-surface-2">
          {list.map((e) => (
            <li key={e.id} className="border-t border-border first:border-t-0">
              <button onClick={() => onPick({ kind: 'existing', exerciseId: e.id })} className="flex w-full items-center gap-2 px-3 py-2.5 text-left">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{e.name}</span>
                  <span className="block text-xs text-muted">
                    {MUSCLE_LABELS[e.primaryMuscle]} · {EQUIPMENT_LABELS[e.equipment]}
                  </span>
                </span>
                {current?.kind === 'existing' && current.exerciseId === e.id && <Check className="size-4 text-accent" />}
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="mb-1 text-[11px] font-bold tracking-wider text-muted uppercase">Als neue Übung anlegen</div>
      <div className="mb-4 space-y-2 rounded-xl bg-surface-2 p-3">
        <input value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={120} aria-label="Name der neuen Übung" className="h-11 w-full rounded-lg bg-surface px-3 text-base outline-none" />
        <div className="grid grid-cols-2 gap-2">
          <select value={muscle} onChange={(e) => setMuscle(e.target.value as Muscle | '')} aria-label="Hauptmuskel" className="h-11 rounded-lg bg-surface px-2 text-sm outline-none">
            <option value="">Hauptmuskel …</option>
            {MUSCLES.map((m) => (
              <option key={m} value={m}>
                {MUSCLE_LABELS[m]}
              </option>
            ))}
          </select>
          <select value={equipment} onChange={(e) => setEquipment(e.target.value as Equipment)} aria-label="Gerät" className="h-11 rounded-lg bg-surface px-2 text-sm outline-none">
            {EQUIPMENT.map((q) => (
              <option key={q} value={q}>
                {EQUIPMENT_LABELS[q]}
              </option>
            ))}
          </select>
        </div>
        <button
          disabled={!muscle || !newName.trim()}
          onClick={() => muscle && onPick({ kind: 'new', name: newName.trim(), muscle, equipment })}
          className="h-11 w-full rounded-lg bg-accent text-sm font-semibold text-bg disabled:opacity-40"
        >
          Neu anlegen
        </button>
      </div>

      <button onClick={() => onPick({ kind: 'skip' })} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-muted">
        <SkipForward className="size-4" /> Diese Übung überspringen
      </button>
    </Sheet>
  )
}

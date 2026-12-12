import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy, MoreVertical, Palette, Pencil, Plus, Shapes, Tag, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { ConfirmSheet, Sheet, SheetAction } from '@/components/ui/Sheet'
import { SortableList } from '@/components/ui/SortableList'
import { db } from '@/db/db'
import { copyDay, deleteDay, getDayExercises, renameDay, reorderDayExercises, setDayLabelColor, setDayShortLabel } from '@/db/plans'
import { useSettings } from '@/db/settings'
import { toast } from '@/components/ui/Toast'
import { DEFAULT_LABEL_COLOR, LABEL_COLORS, labelStyle } from '@/lib/labelColors'
import { formatLoad, formatRepRange, formatRest } from '@/lib/format'
import { loadKind } from '@/domain/load'
import { exerciseHistory } from '@/db/workouts'
import { dayLabel, dayShortLabel, lastDoneAt, relativeDayLong } from '@/db/stats'
import { formatLastSets } from '@/features/workout/formatStats'
import { NameSheet } from './NameSheet'
import { DayIconSheet } from './DayIconSheet'
import { DayBadge } from '@/components/DayBadge'
import { dayIconDef } from '@/lib/dayIcons'
import { PlanExerciseSheet } from './PlanExerciseSheet'

export function DayEditorPage() {
  const { planId = '', dayId = '' } = useParams()
  const navigate = useNavigate()
  const settings = useSettings()
  const [menuOpen, setMenuOpen] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [labelOpen, setLabelOpen] = useState(false)
  const [colorOpen, setColorOpen] = useState(false)
  const [iconOpen, setIconOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [copyOpen, setCopyOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)

  const day = useLiveQuery(() => db.planDays.get(dayId), [dayId])
  const plan = useLiveQuery(() => db.plans.get(planId), [planId])
  const rows = useLiveQuery(async () => {
    const pes = await getDayExercises(dayId)
    const exs = await db.exercises.bulkGet(pes.map((p) => p.exerciseId))
    return Promise.all(pes.map(async (pe, i) => ({ ...pe, exercise: exs[i], last: (await exerciseHistory(pe.exerciseId, db, { limit: 1 }))[0]?.sets ?? [] })))
  }, [dayId])
  const plans = useLiveQuery(async () => (await db.plans.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'de')), [])
  const lastDone = useLiveQuery(async () => (await lastDoneAt(dayId)) ?? null, [dayId])

  if (day === undefined && rows === undefined) return null
  if (!day) {
    return (
      <>
        <PageHeader title="Trainingstag" backTo={`/plans/${planId}`} />
        <p className="p-6 text-center text-muted">Dieser Trainingstag existiert nicht mehr.</p>
      </>
    )
  }

  const unit = settings?.unit ?? 'kg'

  return (
    <>
      <PageHeader
        title={
          <span className="flex min-w-0 items-center gap-2">
            {day.icon && dayIconDef(day.icon) && <DayBadge day={day} size={30} />}
            <span className="truncate">{day.name}</span>
          </span>
        }
        eyebrow={plan?.name}
        backTo={`/plans/${planId}`}
        action={
          <div className="flex gap-2">
          <Link to={`/plans/${planId}/days/${day.id}/add`} className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-bg" aria-label="Übung hinzufügen">
            <Plus className="size-[22px]" strokeWidth={2.6} />
          </Link>
          <button onClick={() => setMenuOpen(true)} className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface text-muted" aria-label="Tag-Menü">
            <MoreVertical className="size-5" />
          </button>
          </div>
        }
      />
      <div className="px-4 pb-6 tabular-nums">
        {lastDone !== undefined && (
          <p className="mb-2 flex items-center justify-between px-1 text-xs text-muted">
            <span>{lastDone === null ? 'Noch nie gemacht' : `Zuletzt gemacht: ${relativeDayLong(lastDone)}`}</span>
            {lastDone !== null && (
              <Link to={`/progress?plan=${day.planId}`} className="font-semibold text-accent">
                Verlauf ›
              </Link>
            )}
          </p>
        )}
        {rows && rows.length === 0 && (
          <p className="px-1 py-6 text-center text-muted">Noch keine Übungen. Füge die erste hinzu.</p>
        )}
        {rows && rows.length > 0 && (
          <SortableList
            items={rows}
            onReorder={(ids) => void reorderDayExercises(day.id, ids)}
            className="space-y-1.5"
            renderItem={(r, handle) => (
              <div className="flex items-center rounded-[14px] bg-surface pr-3">
                {handle}
                <button onClick={() => setEditId(r.id)} className="flex min-w-0 flex-1 items-center gap-2 py-2.5 text-left">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold">{r.exercise?.name ?? 'Unbekannte Übung'}</span>
                    <span className="truncate text-[11px] text-muted">
                      {r.warmupSets ? `${r.warmupSets} Aufw. + ` : ''}
                      {r.sets} × {formatRepRange(loadKind(r.exercise), r.repMin, r.repMax)}
                      {settings?.showRir && ` · RIR ${r.targetRir}`} · {formatRest(r.restSeconds)}
                      {r.notes && ` · ${r.notes}`}
                    </span>
                    <span className="truncate text-[11px] text-muted/80">{r.last.length ? `Zuletzt ${formatLastSets(r.last, unit, loadKind(r.exercise))}` : 'Noch nicht trainiert'}</span>
                  </span>
                  <span className="shrink-0 text-[13px] font-bold">{r.startWeight != null && loadKind(r.exercise) !== 'time' ? formatLoad(loadKind(r.exercise), r.startWeight, unit) : ''}</span>
                </button>
              </div>
            )}
          />
        )}
        <Link
          to={`/plans/${planId}/days/${day.id}/add`}
          className="mt-3 flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-accent font-semibold text-bg"
        >
          <Plus className="size-5" /> Übung hinzufügen
        </Link>
        {rows && rows.length > 1 && <p className="mt-3 text-center text-xs text-muted">Am Griff ⋮⋮ ziehen, um die Reihenfolge zu ändern.</p>}
      </div>

      <PlanExerciseSheet planExerciseId={editId} onClose={() => setEditId(null)} />

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={day.name}>
        <SheetAction icon={Pencil} label="Umbenennen" onClick={() => { setMenuOpen(false); setRenameOpen(true) }} />
        <SheetAction icon={Tag} label={`Kürzel: ${dayLabel(day)}`} onClick={() => { setMenuOpen(false); setLabelOpen(true) }} />
        <SheetAction icon={Shapes} label={dayIconDef(day.icon) ? `Symbol: ${dayIconDef(day.icon)!.label}` : 'Symbol wählen'} iconClassName="text-suggest" onClick={() => { setMenuOpen(false); setIconOpen(true) }} />
        <SheetAction icon={Palette} label="Farbe des Kürzels" onClick={() => { setMenuOpen(false); setColorOpen(true) }} />
        <SheetAction icon={Copy} label="Trainingstag kopieren" onClick={() => { setMenuOpen(false); setCopyOpen(true) }} />
        <SheetAction icon={Trash2} label="Trainingstag löschen" danger onClick={() => { setMenuOpen(false); setDeleteOpen(true) }} />
      </Sheet>
      <Sheet open={copyOpen} onClose={() => setCopyOpen(false)} title="Kopieren nach …">
        <p className="mb-3 text-sm text-muted">„{day.name}“ wird mit allen Übungen als neuer Trainingstag angelegt.</p>
        {[...(plans ?? [])].sort((a, b) => Number(b.id === planId) - Number(a.id === planId)).map((p) => (
          <SheetAction
            key={p.id}
            icon={Copy}
            label={p.id === planId ? `Dieser Plan (${p.name})` : p.name}
            onClick={async () => {
              setCopyOpen(false)
              const copy = await copyDay(day.id, p.id)
              toast(`„${copy.name}“ erstellt`)
              navigate(`/plans/${p.id}/days/${copy.id}`)
            }}
          />
        ))}
      </Sheet>
      <NameSheet
        open={renameOpen}
        title="Tag umbenennen"
        initial={day.name}
        confirmLabel="Speichern"
        onClose={() => setRenameOpen(false)}
        onSave={(name) => void renameDay(day.id, name)}
      />
      <DayIconSheet day={day} open={iconOpen} onClose={() => setIconOpen(false)} />
      <Sheet open={colorOpen} onClose={() => setColorOpen(false)} title="Farbe des Kürzels">
        <div className="mb-4 flex justify-center">
          <span className="flex h-12 min-w-12 items-center justify-center rounded-xl px-3 text-base font-extrabold" style={labelStyle(day.labelColor)}>
            {dayLabel(day)}
          </span>
          {day.icon && dayIconDef(day.icon) && <DayBadge day={day} size={48} className="ml-2" />}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {LABEL_COLORS.map(([name, hex]) => {
            const selected = (day.labelColor ?? DEFAULT_LABEL_COLOR) === hex
            return (
              <button
                key={hex}
                onClick={() => void setDayLabelColor(day.id, hex === DEFAULT_LABEL_COLOR ? undefined : hex)}
                aria-pressed={selected}
                className={`flex h-12 items-center justify-center gap-1.5 rounded-xl bg-surface-2 text-sm font-semibold ${selected ? 'shadow-[inset_0_0_0_2px_var(--color-text)]' : ''}`}
              >
                <span className="size-4 rounded-full" style={{ backgroundColor: hex }} />
                {name}
                {selected && <Check className="size-4" />}
              </button>
            )
          })}
        </div>
      </Sheet>
      <NameSheet
        open={labelOpen}
        title="Kürzel für den Kalender"
        initial={day.shortLabel ?? ''}
        placeholder={dayShortLabel(day.name)}
        maxLength={3}
        allowEmpty
        hint={`Max. 3 Zeichen, z. B. OK, UK, GK. Leer lassen = automatisch („${dayShortLabel(day.name)}“).`}
        confirmLabel="Speichern"
        onClose={() => setLabelOpen(false)}
        onSave={(label) => void setDayShortLabel(day.id, label)}
      />
      <ConfirmSheet
        open={deleteOpen}
        title="Trainingstag löschen?"
        text={`„${day.name}“ und seine Übungen werden aus dem Plan entfernt.`}
        confirmLabel="Löschen"
        danger
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          await deleteDay(day.id)
          navigate(`/plans/${planId}`, { replace: true })
        }}
      />
    </>
  )
}

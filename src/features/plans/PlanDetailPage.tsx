import { useLiveQuery } from 'dexie-react-hooks'
import { CheckCircle2, ChevronRight, Copy, MoreVertical, Pencil, Plus, Share2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { ConfirmSheet, Sheet, SheetAction } from '@/components/ui/Sheet'
import { SortableList } from '@/components/ui/SortableList'
import { toast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import { addDay, deletePlan, duplicatePlan, getDayExercises, getDays, renamePlan, reorderDays, setActivePlan } from '@/db/plans'
import { useSettings } from '@/db/settings'
import { DEFAULT_LABEL_COLOR } from '@/lib/labelColors'
import { DayBadge } from '@/components/DayBadge'
import { NameSheet } from './NameSheet'
import { PlanCoverage } from './PlanCoverage'
import { ShareSheet } from '../share/ShareSheet'

export function PlanDetailPage() {
  const { planId = '' } = useParams()
  const navigate = useNavigate()
  const settings = useSettings()
  const [menuOpen, setMenuOpen] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [newDayOpen, setNewDayOpen] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)

  const plan = useLiveQuery(() => db.plans.get(planId), [planId])
  const days = useLiveQuery(async () => {
    const list = await getDays(planId)
    return Promise.all(
      list.map(async (d) => {
        const pes = await getDayExercises(d.id)
        // Dauer wie auf dem Training-Tab geschätzt: Sätze × (Pause + 45 s), auf 5 min gerundet
        const minutes = Math.round(pes.reduce((a, p) => a + p.sets * (p.restSeconds + 45), 0) / 60 / 5) * 5
        return { ...d, exerciseCount: pes.length, setCount: pes.reduce((a, p) => a + p.sets, 0), minutes }
      }),
    )
  }, [planId])

  if (plan === undefined && days === undefined) return null
  if (!plan) {
    return (
      <>
        <PageHeader title="Plan" backTo="/plans" />
        <p className="p-6 text-center text-muted">Dieser Plan existiert nicht mehr.</p>
      </>
    )
  }

  const isActive = settings?.activePlanId === plan.id

  return (
    <>
      <PageHeader
        title={plan.name}
        backTo="/plans"
        action={
          <button onClick={() => setMenuOpen(true)} className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface text-muted" aria-label="Plan-Menü">
            <MoreVertical className="size-6" />
          </button>
        }
      />
      <div className="mx-auto max-w-lg space-y-4 px-4 pb-6">
        {isActive ? (
          <div className="flex items-center gap-2 rounded-xl bg-accent/10 px-4 py-3 text-sm font-medium text-accent">
            <CheckCircle2 className="size-5" /> Aktiver Plan
          </div>
        ) : (
          <button
            onClick={() => void setActivePlan(plan.id).then(() => toast('Als aktiven Plan gesetzt'))}
            className="h-12 w-full rounded-xl border border-border bg-surface font-medium"
          >
            Als aktiven Plan setzen
          </button>
        )}
        {plan.importedFrom && <p className="px-1 text-sm text-muted">Importiert von {plan.importedFrom}</p>}

        <section>
          <h2 className="mb-2 px-1 text-sm font-medium text-muted">Trainingstage</h2>
          {days && days.length > 0 && (
            <SortableList
              items={days}
              onReorder={(ids) => void reorderDays(plan.id, ids)}
              className="space-y-2"
              renderItem={(d, handle) => (
                <div className="flex items-center rounded-2xl bg-surface pr-2">
                  {handle}
                  <Link to={`/plans/${plan.id}/days/${d.id}`} className="flex min-w-0 flex-1 items-center gap-2.5 py-3">
                    <DayBadge day={d} size={36} />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold" style={{ color: d.labelColor ?? DEFAULT_LABEL_COLOR }}>
                        {d.name}
                      </div>
                      <div className="text-sm text-muted">
                        {d.exerciseCount === 0 ? 'Noch keine Übungen' : `${d.exerciseCount} Übungen · ${d.setCount} Sätze${d.minutes > 0 ? ` · ~${d.minutes} min` : ''}`}
                      </div>
                    </div>
                    <ChevronRight className="size-5 shrink-0 text-muted" />
                  </Link>
                </div>
              )}
            />
          )}
          <button
            onClick={() => setNewDayOpen(true)}
            className="mt-2 flex h-14 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-border font-medium text-accent"
          >
            <Plus className="size-5" /> Trainingstag hinzufügen
          </button>
        </section>

        <PlanCoverage planId={plan.id} />
      </div>

      <Sheet open={menuOpen} onClose={() => setMenuOpen(false)} title={plan.name}>
        <SheetAction icon={Share2} label="Plan teilen" onClick={() => { setMenuOpen(false); setShareOpen(true) }} />
        <SheetAction icon={Pencil} label="Umbenennen" onClick={() => { setMenuOpen(false); setRenameOpen(true) }} />
        <SheetAction
          icon={Copy}
          label="Duplizieren"
          onClick={async () => {
            setMenuOpen(false)
            const copy = await duplicatePlan(plan.id)
            toast(`„${copy.name}“ erstellt`)
            navigate(`/plans/${copy.id}`)
          }}
        />
        <SheetAction icon={Trash2} label="Plan löschen" danger onClick={() => { setMenuOpen(false); setDeleteOpen(true) }} />
      </Sheet>

      <NameSheet
        open={renameOpen}
        title="Plan umbenennen"
        initial={plan.name}
        confirmLabel="Speichern"
        onClose={() => setRenameOpen(false)}
        onSave={(name) => void renamePlan(plan.id, name)}
      />
      <NameSheet
        open={newDayOpen}
        title="Neuer Trainingstag"
        initial=""
        placeholder={`z. B. Oberkörper A`}
        confirmLabel="Hinzufügen"
        onClose={() => setNewDayOpen(false)}
        onSave={async (name) => {
          const day = await addDay(plan.id, name)
          navigate(`/plans/${plan.id}/days/${day.id}`)
        }}
      />
      <ConfirmSheet
        open={deleteOpen}
        title="Plan löschen?"
        text={`„${plan.name}“ mit allen Trainingstagen wird gelöscht. Bereits absolvierte Trainings bleiben im Verlauf erhalten.`}
        confirmLabel="Löschen"
        danger
        onClose={() => setDeleteOpen(false)}
        onConfirm={async () => {
          await deletePlan(plan.id)
          toast('Plan gelöscht')
          navigate('/plans', { replace: true })
        }}
      />
      <ShareSheet planId={plan.id} open={shareOpen} onClose={() => setShareOpen(false)} />
    </>
  )
}

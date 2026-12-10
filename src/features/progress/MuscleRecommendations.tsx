import { useLiveQuery } from 'dexie-react-hooks'
import { Dumbbell, Lightbulb, Repeat } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { db } from '@/db/db'
import { getSettings } from '@/db/settings'
import { rollingMuscleVolume } from '@/db/stats'
import { MUSCLES, type Muscle } from '@/db/types'
import { recommendMuscles, recommendProgression, type RecommendationTone } from '@/domain/muscleRecommendations'
import { MUSCLE_LABELS } from '@/lib/labels'
import { Collapsible } from './MuscleMap'

const TONE: Record<RecommendationTone, string> = { low: '#f87171', under: '#fb923c', high: '#a78bfa', warn: '#fb923c' }

/** Arbeitssatz-Wiederholungen des letzten abgeschlossenen Trainings je Übung */
async function lastRepsByExercise(exerciseIds: string[]): Promise<Map<string, number[]>> {
  const out = new Map<string, number[]>()
  for (const id of exerciseIds) {
    const wes = await db.workoutExercises.where('exerciseId').equals(id).toArray()
    if (wes.length === 0) continue
    const workouts = (await db.workouts.bulkGet(wes.map((w) => w.workoutId))).filter((w) => w?.endedAt)
    const last = workouts.sort((a, b) => b!.startedAt - a!.startedAt)[0]
    const we = last && wes.find((w) => w.workoutId === last.id)
    if (!we) continue
    const sets = await db.workoutSets.where('workoutExerciseId').equals(we.id).toArray()
    const reps = sets.filter((s) => s.completedAt && s.setType === 'working' && s.actualReps).map((s) => s.actualReps!)
    if (reps.length) out.set(id, reps)
  }
  return out
}

/** Plan-Volumen je Muskel (Sätze pro Woche) – jeder Plantag zählt einmal pro Woche */
async function loadRecommendations() {
  const { activePlanId } = await getSettings()
  const plan = activePlanId ? await db.plans.get(activePlanId) : undefined
  if (!plan) return null
  const days = await db.planDays.where('planId').equals(plan.id).toArray()
  const pes = days.length ? await db.planExercises.where('planDayId').anyOf(days.map((d) => d.id)).toArray() : []
  const exercises = await db.exercises.toArray()
  const byId = new Map(exercises.map((e) => [e.id, e]))
  const planned = new Map<Muscle, number>(MUSCLES.map((m) => [m, 0]))
  const dayLoad = new Map<string, number>()
  for (const pe of pes) {
    const e = byId.get(pe.exerciseId)
    if (!e) continue
    planned.set(e.primaryMuscle, (planned.get(e.primaryMuscle) ?? 0) + pe.sets)
    for (const s of e.secondaryMuscles) planned.set(s, (planned.get(s) ?? 0) + pe.sets * 0.5)
    dayLoad.set(pe.planDayId, (dayLoad.get(pe.planDayId) ?? 0) + pe.sets)
  }
  const actual = new Map<Muscle, number>((await rollingMuscleVolume(28)).map((v) => [v.muscle, v.sets]))
  const planEx = [...new Map(pes.map((p) => [p.exerciseId, p])).values()].filter((p) => byId.get(p.exerciseId)?.type !== 'time')
  const lastReps = await lastRepsByExercise(planEx.map((p) => p.exerciseId))
  const progression = recommendProgression(
    planEx.map((p) => ({
      exerciseId: p.exerciseId,
      name: byId.get(p.exerciseId)!.name,
      muscle: byId.get(p.exerciseId)!.primaryMuscle,
      lastReps: lastReps.get(p.exerciseId) ?? [],
      weightStep: p.weightStep,
      repMin: p.repMin,
      repMax: p.repMax,
      trigger: p.progressionTrigger,
      sets: p.sets,
    })),
  )
  const volume = recommendMuscles({
    planName: plan.name,
    planned,
    actual,
    days: days.map((d) => ({ name: d.name, sets: dayLoad.get(d.id) ?? 0 })),
    exercises,
    planExerciseIds: new Set(pes.map((p) => p.exerciseId)),
  })
  return { volume, progression }
}

function Row({ id, expanded, onToggle, title, headline, color, icon, children }: { id: string; expanded: string | null; onToggle: (id: string) => void; title: string; headline: string; color: string; icon?: ReactNode; children: ReactNode }) {
  const isOpen = expanded === id
  return (
    <div className="rounded-[14px] bg-surface-2">
      <button onClick={() => onToggle(id)} aria-expanded={isOpen} className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left">
        <span aria-hidden className="mt-1 flex size-2.5 shrink-0 items-center justify-center rounded-full" style={{ background: color }} />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">{title}</span>
          <span className="block text-[12px]" style={{ color }}>
            {headline}
          </span>
        </span>
        {icon ?? <Lightbulb className={`mt-0.5 size-4 shrink-0 ${isOpen ? 'text-suggest' : 'text-muted'}`} />}
      </button>
      {isOpen && <div className="space-y-2 px-3 pb-3 pl-[34px] text-[13px] leading-relaxed text-[#c3c8d1]">{children}</div>}
    </div>
  )
}

const Heading = ({ children }: { children: ReactNode }) => <div className="px-1 pt-1 text-[11px] font-bold tracking-wider text-muted">{children}</div>

/** Empfehlungen zum aktiven Plan: Steigerung je Übung (Wiederholungen oder Gewicht) und Plan-Volumen je Muskel – jeweils mit Erklärung. */
export function MuscleRecommendations() {
  const [open, setOpen] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const data = useLiveQuery(loadRecommendations, [])
  if (data === undefined) return null
  const toggle = (id: string) => setExpanded(expanded === id ? null : id)
  const total = data ? data.volume.length + data.progression.length : 0

  return (
    <Collapsible title="Empfehlungen" count={total} open={open} onToggle={() => setOpen(!open)}>
      {data === null ? (
        <p className="text-sm text-muted">Kein aktiver Plan – wähle unter „Pläne“ einen Plan aus, dann erscheinen hier Empfehlungen.</p>
      ) : total === 0 ? (
        <p className="text-sm text-muted">Dein Plan deckt alle Muskeln im Zielbereich ab und du trainierst ihn wie geplant. Weiter so!</p>
      ) : (
        <div className="space-y-2">
          {data.progression.length > 0 && (
            <>
              <Heading>STEIGERUNG BEIM NÄCHSTEN TRAINING</Heading>
              <p className="px-1 text-[11px] text-muted">Nach dem letzten Training und den Einstellungen jeder Übung im Plan: Wiederholungsziel erreicht → mehr Gewicht, sonst mehr Wiederholungen.</p>
              {data.progression.map((t) => (
                <Row
                  key={t.exerciseId}
                  id={`p-${t.exerciseId}`}
                  expanded={expanded}
                  onToggle={toggle}
                  title={t.name}
                  headline={t.headline}
                  color="var(--color-suggest)"
                  icon={t.kind === 'weight' ? <Dumbbell className="mt-0.5 size-4 shrink-0 text-suggest" /> : <Repeat className="mt-0.5 size-4 shrink-0 text-suggest" />}
                >
                  {t.explanation.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </Row>
              ))}
            </>
          )}
          {data.volume.length > 0 && (
            <>
              <Heading>PLAN-VOLUMEN JE MUSKEL</Heading>
              <p className="px-1 text-[11px] text-muted">
                Basis: dein aktiver Plan, jeder Trainingstag einmal pro Woche. Hauptmuskel zählt voll, Hilfsmuskel halb. Zielbereich: 6–12 Sätze pro Muskel und Woche.
              </p>
              {data.volume.map((r) => (
                <Row key={r.muscle} id={`v-${r.muscle}`} expanded={expanded} onToggle={toggle} title={MUSCLE_LABELS[r.muscle]} headline={r.headline} color={TONE[r.tone]}>
                  {r.explanation.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                  {r.suggestions.length > 0 && (
                    <div>
                      <div className="text-[11px] font-bold tracking-wider text-muted">ÜBUNGSIDEEN</div>
                      <ul className="mt-1 flex flex-wrap gap-1.5">
                        {r.suggestions.map((s) => (
                          <li key={s} className="rounded-full bg-border px-2.5 py-1 text-xs font-semibold text-text">
                            {s}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </Row>
              ))}
            </>
          )}
        </div>
      )}
    </Collapsible>
  )
}

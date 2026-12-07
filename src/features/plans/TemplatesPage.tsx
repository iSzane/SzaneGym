import { useLiveQuery } from 'dexie-react-hooks'
import { useNavigate } from 'react-router'
import { PageHeader } from '@/components/ui/PageHeader'
import { db } from '@/db/db'
import { TEMPLATES, createPlanFromTemplate } from '@/domain/templates'
import { toast } from '@/components/ui/Toast'

export function TemplatesPage() {
  const navigate = useNavigate()
  const names = useLiveQuery(async () => new Map((await db.exercises.toArray()).map((e) => [e.key, e.name])), [])

  const use = async (id: string) => {
    const plan = await createPlanFromTemplate(id)
    toast(`„${plan.name}“ erstellt`)
    navigate(`/plans/${plan.id}`, { replace: true })
  }

  return (
    <>
      <PageHeader title="Vorlage wählen" backTo="/plans" />
      <div className="mx-auto max-w-lg space-y-3 px-4 pb-6">
        <p className="px-1 text-sm text-muted">
          Evidenzbasiert: 2–3 harte Sätze pro Übung, 6–12 Wiederholungen. Alles lässt sich danach anpassen.
        </p>
        {TEMPLATES.map((t) => (
          <section key={t.id} className="rounded-2xl bg-surface p-4">
            <div className="mb-1 flex items-baseline justify-between gap-2">
              <h2 className="text-lg font-bold">{t.name}</h2>
              <span className="shrink-0 text-sm text-accent">{t.frequency}</span>
            </div>
            <p className="mb-3 text-sm text-muted">{t.description}</p>
            <div className="mb-4 space-y-2">
              {t.days.map((d) => (
                <details key={d.name} className="rounded-xl bg-surface-2 px-3 py-2">
                  <summary className="cursor-pointer text-sm font-medium">
                    {d.name} <span className="text-muted">· {d.exercises.length} Übungen</span>
                  </summary>
                  <ul className="mt-2 space-y-1 text-sm text-muted">
                    {d.exercises.map(([key, sets, min, max]) => (
                      <li key={key}>
                        {names?.get(key) ?? key} – {sets} × {min}–{max}
                      </li>
                    ))}
                  </ul>
                </details>
              ))}
            </div>
            <button onClick={() => void use(t.id)} className="h-12 w-full rounded-xl bg-accent font-semibold text-bg">
              Vorlage übernehmen
            </button>
          </section>
        ))}
      </div>
    </>
  )
}

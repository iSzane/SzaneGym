import { describe, expect, it } from 'vitest'
import { BUILTIN_EXERCISES } from '@/db/seed/exercises'
import { buildClaudePrompt, buildPlanFile, guessEquipment, guessMuscle, isTextPlan, matchExercise, parseMarkdownPlan, type Resolution } from './markdownImport'
import { planFileSchema } from './shareFormat'

const TABLE = `# Oberkörper / Unterkörper

Hier ist dein Plan:

## Tag A – Oberkörper
| Übung | Sätze | Wdh | Pause | Gewicht |
|---|---|---|---|---|
| Bankdrücken (Langhantel) | 3 | 6–10 | 2:30 | 60 kg |
| Seitheben (Kabel) | 2 | 10–15 | 1:30 | – |
| Klimmzüge | 3 | 6-10 | 2 min | +10 kg |

## Tag B – Unterkörper
| Übung | Sätze × Wdh | Pause |
|---|---|---|
| Beinpresse | 3 × 8–12 | 150 s |
| Plank | 2 × 30–60 | 60 s |

**Hinweis:** Steigere das Gewicht, wenn du oben im Bereich bist.
`

describe('Text-Plan lesen', () => {
  it('Tabellen mit Spalten Sätze/Wdh/Pause/Gewicht', () => {
    const plan = parseMarkdownPlan(TABLE)
    expect(plan.name).toBe('Oberkörper / Unterkörper')
    expect(plan.days.map((d) => [d.name, d.exercises.length])).toEqual([['Tag A – Oberkörper', 3], ['Tag B – Unterkörper', 2]])
    expect(plan.days[0]!.exercises[0]).toMatchObject({ rawName: 'Bankdrücken (Langhantel)', sets: 3, repMin: 6, repMax: 10, restSeconds: 150, weight: 60 })
    expect(plan.days[0]!.exercises[1]).toMatchObject({ rawName: 'Seitheben (Kabel)', sets: 2, repMin: 10, repMax: 15, restSeconds: 90 })
    expect(plan.days[0]!.exercises[1]!.weight).toBeUndefined()
    expect(plan.days[0]!.exercises[2]).toMatchObject({ rawName: 'Klimmzüge', repMin: 6, repMax: 10, restSeconds: 120, weight: 10 })
  })

  it('Spalte „Sätze × Wdh“ und Pause in Sekunden', () => {
    const b = parseMarkdownPlan(TABLE).days[1]!
    expect(b.exercises[0]).toMatchObject({ rawName: 'Beinpresse', sets: 3, repMin: 8, repMax: 12, restSeconds: 150 })
    expect(b.exercises[1]).toMatchObject({ rawName: 'Plank', sets: 2, repMin: 30, repMax: 60, restSeconds: 60 })
  })

  it('Listen mit fetten Tag-Überschriften', () => {
    const plan = parseMarkdownPlan(`**Tag A: Push**
1. Bankdrücken (Kurzhantel) – 3 × 8–12, Pause 2:00
2. **Seitheben** (Kabel): 3x12-15 · 90 s Pause · RIR 0
- Pushdowns (Kabel) - 2 Sätze à 10-12 Wdh.

**Tag B: Pull**
* Latzug (breit) | 3×8–10 | 60 kg`)
    expect(plan.name).toBe('Importierter Plan')
    expect(plan.days.map((d) => d.name)).toEqual(['Tag A: Push', 'Tag B: Pull'])
    const a = plan.days[0]!.exercises
    expect(a[0]).toMatchObject({ rawName: 'Bankdrücken (Kurzhantel)', sets: 3, repMin: 8, repMax: 12, restSeconds: 120 })
    expect(a[1]).toMatchObject({ rawName: 'Seitheben (Kabel)', sets: 3, repMin: 12, repMax: 15, restSeconds: 90, rir: 0 })
    expect(a[2]).toMatchObject({ rawName: 'Pushdowns (Kabel)', sets: 2, repMin: 10, repMax: 12 })
    expect(plan.days[1]!.exercises[0]).toMatchObject({ rawName: 'Latzug (breit)', sets: 3, repMin: 8, repMax: 10, weight: 60 })
  })

  it('ohne Überschrift: ein Tag; Fließtext wird ignoriert', () => {
    const plan = parseMarkdownPlan('Klar, hier dein Plan!\nKniebeuge (Langhantel) 4 x 5\nViel Erfolg beim Training 💪')
    expect(plan.days).toHaveLength(1)
    expect(plan.days[0]!.exercises.map((e) => e.rawName)).toEqual(['Kniebeuge (Langhantel)'])
  })

  it('kein Plan → keine Tage', () => {
    expect(parseMarkdownPlan('Hallo, das ist nur Text.').days).toEqual([])
  })

  it('unterscheidet Text-Pläne von Code und JSON', () => {
    expect(isTextPlan(TABLE)).toBe(true)
    expect(isTextPlan('SZANEGYM:abc')).toBe(false)
    expect(isTextPlan('{"format":"szanegym.plan"}')).toBe(false)
  })
})

describe('Übungen zuordnen', () => {
  const m = (name: string) => matchExercise(name, BUILTIN_EXERCISES)

  it('exakte Namen und Schreibvarianten', () => {
    expect(m('Bankdrücken (Langhantel)')).toMatchObject({ status: 'exact', best: { key: 'bench_press_barbell' } })
    expect(m('Bankdruecken mit Langhantel')).toMatchObject({ status: 'exact', best: { key: 'bench_press_barbell' } })
    expect(m('Seitheben am Kabel')).toMatchObject({ status: 'exact', best: { key: 'cable_lateral_raise' } })
    expect(m('Seitheben Maschine')).toMatchObject({ status: 'exact', best: { key: 'machine_lateral_raise' } })
    expect(m('klimmzüge')).toMatchObject({ status: 'exact', best: { key: 'pull_up' } })
    expect(m('Klimmzug')).toMatchObject({ status: 'exact', best: { key: 'pull_up' } })
    expect(m('Kniebeuge (LH)')).toMatchObject({ status: 'exact', best: { key: 'squat_barbell' } })
    expect(m('Bizepscurls Kurzhantel').best).toBeUndefined()
  })

  it('ohne Gerät bleibt es unsicher, mit Vorschlag', () => {
    const r = m('Seitheben')
    expect(r.status).toBe('likely')
    expect(r.best?.name).toMatch(/^Seitheben/)
    expect(r.candidates.length).toBeGreaterThan(1)
    expect(m('Latzug').status).toBe('likely')
  })

  it('unbekannte Übungen', () => {
    expect(m('Burpees').status).toBe('unknown')
    expect(m('Reiner Unsinn xyz').status).toBe('unknown')
  })

  it('Vorschläge für neue Übungen', () => {
    expect(guessMuscle('Hammer Curls am Kabel')).toBe('biceps')
    expect(guessMuscle('Wadenheben im Sitzen')).toBe('calves')
    expect(guessMuscle('Burpees')).toBeNull()
    expect(guessEquipment('Rudern (Kurzhantel)')).toBe('dumbbell')
    expect(guessEquipment('Dips')).toBe('bodyweight')
  })
})

describe('Plan-Datei bauen', () => {
  const defaults = { restCompoundSeconds: 150, restIsolationSeconds: 90 }
  const resolve = (raw: string): Resolution => {
    const r = matchExercise(raw, BUILTIN_EXERCISES)
    return r.best ? { kind: 'existing', exerciseId: r.best.id } : { kind: 'new', name: raw, muscle: 'abs', equipment: 'bodyweight' }
  }

  it('ergibt ein gültiges Plan-Format mit Standardwerten für Fehlendes', () => {
    const md = parseMarkdownPlan(TABLE + '\n## Tag C\n| Übung |\n| Sätze |\n')
    const file = buildPlanFile(md, '', resolve, BUILTIN_EXERCISES, defaults)
    expect(planFileSchema.safeParse(file).success).toBe(true)
    expect(file.plan.name).toBe('Oberkörper / Unterkörper')
    const bench = file.plan.days[0]!.exercises[0]!
    expect(bench).toMatchObject({ exerciseKey: 'bench_press_barbell', sets: 3, repMin: 6, repMax: 10, restSeconds: 150, weight: 60 })
    expect(file.plan.days[0]!.exercises[1]).toMatchObject({ exerciseKey: 'cable_lateral_raise', restSeconds: 90, weight: null })
    expect(file.exercises.map((e) => e.key)).toContain('pull_up')
  })

  it('unbekannte Übung wird als eigene angelegt, „Überspringen“ lässt sie weg', () => {
    const md = parseMarkdownPlan('## A\nBurpees 3 x 10\nBeinpresse 3 x 10')
    const withNew = buildPlanFile(md, 'Test', resolve, BUILTIN_EXERCISES, defaults)
    expect(withNew.plan.days[0]!.exercises.map((e) => e.exerciseKey)).toEqual(['import_burpees', 'leg_press'])
    expect(withNew.exercises.find((e) => e.key === 'import_burpees')).toMatchObject({ name: 'Burpees', primaryMuscle: 'abs', equipment: 'bodyweight', type: 'reps' })
    const skipped = buildPlanFile(md, 'Test', (raw) => (raw === 'Burpees' ? { kind: 'skip' } : resolve(raw)), BUILTIN_EXERCISES, defaults)
    expect(skipped.plan.days[0]!.exercises.map((e) => e.exerciseKey)).toEqual(['leg_press'])
    expect(skipped.plan.name).toBe('Test')
  })

  it('Halteübung ohne Angabe: 30–60 Sekunden; Werte werden begrenzt', () => {
    const md = parseMarkdownPlan('## A\n| Übung | Sätze |\n|---|---|\n| Plank | 40 |')
    const file = buildPlanFile(md, 'T', resolve, BUILTIN_EXERCISES, defaults)
    expect(file.plan.days[0]!.exercises[0]).toMatchObject({ exerciseKey: 'plank', sets: 20, repMin: 30, repMax: 60 })
  })
})

describe('Prompt für Claude', () => {
  it('enthält Format, Regeln und die Übungsliste', () => {
    const p = buildClaudePrompt(['Bankdrücken (Langhantel)', 'Klimmzüge'])
    expect(p).toContain('| Übung | Sätze | Wdh | Pause | Gewicht |')
    expect(p).toContain('- Bankdrücken (Langhantel)')
    expect(p).toContain('- Klimmzüge')
    // Das Beispielformat im Prompt muss von der App selbst lesbar sein
    expect(parseMarkdownPlan(p.split('Regeln:')[0]!).days[0]!.exercises).toHaveLength(2)
  })
})

describe('Tabelle aus Claude kopiert (Tabulator, ohne Markdown)', () => {
  const PASTE = [
    'OK / UK Claude',
    'Tag A – Oberkörper 1',
    'Übung\tSätze\tWdh\tPause\tGewicht',
    'Bankdrücken (Langhantel)\t3\t6–10\t2:30\t–',
    'Langhantelrudern\t3\t6–10\t2:30\t–',
    'Tag B – Unterkörper 1',
    'Übung\tSätze\tWdh\tPause\tGewicht',
    'Beinpresse\t3\t10–15\t2:00\t–',
    'Unterarmstütz (Plank)\t2\t45–60 s\t1:00\t–',
  ].join('\n')

  it('erkennt Titel, Tage und Übungen', () => {
    const plan = parseMarkdownPlan(PASTE)
    expect(plan.name).toBe('OK / UK Claude')
    expect(plan.days.map((d) => [d.name, d.exercises.length])).toEqual([['Tag A – Oberkörper 1', 2], ['Tag B – Unterkörper 1', 2]])
    expect(plan.days[0]!.exercises[0]).toMatchObject({ rawName: 'Bankdrücken (Langhantel)', sets: 3, repMin: 6, repMax: 10, restSeconds: 150 })
    expect(plan.days[1]!.exercises[1]).toMatchObject({ rawName: 'Unterarmstütz (Plank)', sets: 2, repMin: 45, repMax: 60, restSeconds: 60 })
    expect(isTextPlan(PASTE)).toBe(true)
  })
})

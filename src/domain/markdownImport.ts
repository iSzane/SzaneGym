/**
 * Plan-Import aus Text (z. B. von Claude): Markdown-Tabellen oder Listen → Plan.
 * Reine Logik ohne Datenbank: Parser, Übungs-Zuordnung, Umwandlung ins PlanFile-Format.
 */
import { EQUIPMENT, MUSCLES, type Equipment, type Exercise, type Muscle } from '@/db/types'
import { newId } from '@/lib/id'
import { PLAN_FORMAT, PLAN_FORMAT_VERSION, type PlanFile } from './shareFormat'

// ---------- Parser ----------

export interface MdExercise {
  /** Name, wie er im Text steht */
  rawName: string
  sets?: number
  repMin?: number
  repMax?: number
  restSeconds?: number
  /** kg; bei Körpergewicht Zusatz (+) bzw. Unterstützung (−) */
  weight?: number
  rir?: number
}

export interface MdDay {
  name: string
  exercises: MdExercise[]
}

export interface MdPlan {
  name: string
  days: MdDay[]
}

const DASH = '[-–—−]'
const clean = (s: string) => s.replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim()
const num = (s: string) => Number(s.replace(',', '.').replace('−', '-'))

function parseReps(text: string): { min: number; max: number } | null {
  const range = text.match(new RegExp(`(\\d+)\\s*(?:${DASH}|bis|to)\\s*(\\d+)`, 'i'))
  if (range) {
    const a = Number(range[1])
    const b = Number(range[2])
    return { min: Math.min(a, b), max: Math.max(a, b) }
  }
  const single = text.match(/(\d+)/)
  return single ? { min: Number(single[1]), max: Number(single[1]) } : null
}

/** Pause in Sekunden: „2:30“, „90 s“, „2 min“, „2–3 min“ (→ der kleinere Wert) */
function parseRest(text: string, bare: 'minutes-if-small' | 'none' = 'none'): number | undefined {
  const clock = text.match(/(\d+):(\d{2})/)
  if (clock) return Number(clock[1]) * 60 + Number(clock[2])
  const min = text.match(new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(?:${DASH}\\s*\\d+(?:[.,]\\d+)?\\s*)?(?:min|minuten?)\\b`, 'i'))
  if (min) return Math.round(num(min[1]!) * 60)
  const sec = text.match(new RegExp(`(\\d+)\\s*(?:${DASH}\\s*\\d+\\s*)?(?:s|sek|sekunden?|sec)\\b`, 'i'))
  if (sec) return Number(sec[1])
  if (bare === 'minutes-if-small') {
    const n = text.match(/^\s*(\d+(?:[.,]\d+)?)\s*$/)
    if (n) return num(n[1]!) <= 10 ? Math.round(num(n[1]!) * 60) : Math.round(num(n[1]!))
  }
  return undefined
}

function parseWeight(text: string, bare = false): number | undefined {
  if (/körpergewicht|bodyweight|\bbw\b/i.test(text) && !/\d/.test(text)) return 0
  const kg = text.match(/([+\-−–]?\s*\d+(?:[.,]\d+)?)\s*(?:kg|kilo)/i)
  if (kg) return num(kg[1]!.replace(/\s/g, '').replace('–', '-'))
  if (bare) {
    const n = text.match(/^\s*([+\-−–]?\s*\d+(?:[.,]\d+)?)\s*$/)
    if (n) return num(n[1]!.replace(/\s/g, '').replace('–', '-'))
  }
  return undefined
}

function parseRir(text: string): number | undefined {
  if (/muskelversagen|failure|versagen/i.test(text)) return 0
  const m = text.match(/rir\s*[:=]?\s*(\d)/i) ?? text.match(/(\d)\s*rir/i)
  return m ? Number(m[1]) : undefined
}

/** Eine Textzeile („Bankdrücken (Langhantel) – 3 × 8–12, Pause 2:30“) als Übung lesen */
function parseExerciseLine(input: string): MdExercise | null {
  const text = clean(input.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, ''))
  const cross = text.match(new RegExp(`(\\d+)\\s*[x×*]\\s*(\\d+)(?:\\s*(?:${DASH}|bis)\\s*(\\d+))?`, 'i'))
  let sets: number | undefined
  let reps: { min: number; max: number } | null = null
  let start = -1
  let end = -1
  if (cross) {
    sets = Number(cross[1])
    const a = Number(cross[2])
    const b = cross[3] ? Number(cross[3]) : a
    reps = { min: Math.min(a, b), max: Math.max(a, b) }
    start = cross.index!
    end = start + cross[0].length
  } else {
    const s = text.match(/(\d+)\s*(?:sätze|saetze|satz|sets?)\b/i)
    const r = text.match(new RegExp(`(\\d+)(?:\\s*(?:${DASH}|bis)\\s*(\\d+))?\\s*(?:wdh\\.?|wiederholungen|reps?)`, 'i'))
    if (!s || !r) return null
    sets = Number(s[1])
    const a = Number(r[1])
    const b = r[2] ? Number(r[2]) : a
    reps = { min: Math.min(a, b), max: Math.max(a, b) }
    start = Math.min(s.index!, r.index!)
    end = Math.max(s.index! + s[0].length, r.index! + r[0].length)
  }
  const before = text.slice(0, start)
  const after = text.slice(end)
  let name = before.replace(/[\s:–—\-|,;(]+$/, '').trim()
  if (!name) name = after.replace(/^[\s:–—\-|,;]+/, '').split(/\s[–—|]\s|,|\(/)[0]!.trim()
  if (!name || name.length > 90 || !/[a-zäöüß]{3}/i.test(name)) return null
  return { rawName: name, sets, repMin: reps.min, repMax: reps.max, restSeconds: parseRest(after.match(/pause[^,;|]*/i)?.[0] ?? '') ?? parseRest(after), weight: parseWeight(after), rir: parseRir(after) }
}

type Field = 'name' | 'sets' | 'reps' | 'setsreps' | 'rest' | 'weight' | 'rir' | 'ignore'

function columnField(header: string): Field {
  const h = clean(header).toLowerCase()
  if (/(sätze|saetze|sets?).*(wdh|reps|wiederh)|^s\s*[x×]\s*w/.test(h)) return 'setsreps'
  if (/^(übung|uebung|exercise|bewegung)/.test(h)) return 'name'
  if (/pause|rest/.test(h)) return 'rest'
  if (/rir|rpe|reserve/.test(h)) return 'rir'
  if (/gewicht|kg|weight|last|load/.test(h)) return 'weight'
  if (/^(sätze|saetze|sets?|satz|s)$/.test(h)) return 'sets'
  if (/wdh|wiederh|reps?/.test(h)) return 'reps'
  return 'ignore'
}

const isSeparatorRow = (line: string) => /^\|?[\s:|-]+\|?$/.test(line) && line.includes('-')
const splitRow = (line: string) => line.replace(/^\||\|$/g, '').split('|').map((c) => clean(c))

function parseTableRow(cells: string[], fields: Field[] | null): MdExercise | null {
  if (!fields) return parseExerciseLine(cells.join(' | '))
  const ex: MdExercise = { rawName: '' }
  cells.forEach((cell, i) => {
    const f = fields[i] ?? 'ignore'
    if (f === 'name') ex.rawName = cell.replace(/^\s*\d+[.)]\s+/, '')
    else if (f === 'sets') ex.sets = parseReps(cell)?.min
    else if (f === 'reps') {
      const r = parseReps(cell)
      if (r) [ex.repMin, ex.repMax] = [r.min, r.max]
    } else if (f === 'setsreps') {
      const line = parseExerciseLine(`x ${cell}`)
      const m = cell.match(new RegExp(`(\\d+)\\s*[x×*]\\s*(\\d+)(?:\\s*(?:${DASH}|bis)\\s*(\\d+))?`, 'i'))
      if (m) {
        ex.sets = Number(m[1])
        const a = Number(m[2])
        const b = m[3] ? Number(m[3]) : a
        ex.repMin = Math.min(a, b)
        ex.repMax = Math.max(a, b)
      } else if (line) {
        ex.sets = line.sets
        ex.repMin = line.repMin
        ex.repMax = line.repMax
      }
    } else if (f === 'rest') ex.restSeconds = parseRest(cell, 'minutes-if-small')
    else if (f === 'weight') ex.weight = parseWeight(cell, true)
    else if (f === 'rir') ex.rir = parseRir(cell) ?? (/^\d$/.test(cell) ? Number(cell) : undefined)
  })
  if (!ex.rawName) ex.rawName = cells[0] ?? ''
  if (!ex.rawName || !/[a-zäöüß]{3}/i.test(ex.rawName)) return null
  return ex
}

const DAY_WORD = /^(?:tag|day|einheit|training|workout|session)\s*[a-z0-9]{1,3}\b/i
const stripTitle = (s: string) => clean(s.replace(/^#+\s*/, '')).replace(/:$/, '').trim()

/**
 * Liest einen Plan aus Text. Erkennt Überschriften (#, ##, **fett**, „Tag A:“) als Plan/Trainingstage
 * sowie Übungen in Markdown-Tabellen oder Listen („Name – 3 × 8–12 · Pause 2:30 · 60 kg“).
 */
export function parseMarkdownPlan(input: string): MdPlan {
  // Aus Word/Webseiten kopierte Tabellen sind tabulatorgetrennt → wie Markdown-Tabellen behandeln
  const lines = input
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => (/\t.*\t/.test(l.trim()) ? `| ${l.trim().split(/\t+/).join(' | ')} |` : l))
  let titleLine: string | undefined
  interface Block {
    name: string
    exercises: MdExercise[]
  }
  const blocks: Block[] = []
  let cur: Block | null = null
  let fields: Field[] | null = null
  const add = (ex: MdExercise) => {
    if (!cur) blocks.push((cur = { name: 'Tag 1', exercises: [] }))
    cur.exercises.push(ex)
  }
  const open = (name: string) => blocks.push((cur = { name: name || `Tag ${blocks.length + 1}`, exercises: [] }))

  for (const raw of lines) {
    const line = raw.trim()
    if (!line) {
      fields = null
      continue
    }
    if (line.startsWith('|')) {
      if (isSeparatorRow(line)) continue
      const cells = splitRow(line)
      const mapped = cells.map(columnField)
      if (mapped.includes('name') && (mapped.includes('sets') || mapped.includes('reps') || mapped.includes('setsreps'))) {
        fields = mapped
        continue
      }
      const ex = parseTableRow(cells, fields)
      if (ex) add(ex)
      continue
    }
    fields = null
    if (line.startsWith('>')) continue
    if (line.startsWith('#')) {
      open(stripTitle(line))
      continue
    }
    const ex = parseExerciseLine(line)
    if (ex) {
      add(ex)
      continue
    }
    if (!cur && titleLine === undefined && !DAY_WORD.test(line) && !/^(?:\*\*|__)|[:!.,?]/.test(line) && line.length <= 60 && !/\d\s*(?:[x×]|sätze|sets)/i.test(line)) {
      titleLine = clean(line)
      continue
    }
    const bold = line.match(/^(?:\*\*|__)(.+?)(?:\*\*|__):?\s*$/)
    if (bold) open(clean(bold[1]!).replace(/:$/, ''))
    else if (DAY_WORD.test(line) || (line.endsWith(':') && line.length <= 60 && !/\d\s*[x×]/.test(line))) open(clean(line).replace(/:$/, ''))
  }

  let name = 'Importierter Plan'
  // Eine Überschrift ganz am Anfang ohne eigene Übungen ist der Plantitel
  if (blocks.length > 1 && blocks[0]!.exercises.length === 0) {
    name = clean(blocks[0]!.name.replace(/^(?:trainingsplan|plan|programm|workout)\s*[:–—-]\s*/i, '')) || name
  }
  if (name === 'Importierter Plan' && titleLine && blocks.some((b) => b.exercises.length)) {
    name = titleLine.replace(/^(?:trainingsplan|plan|programm|workout)\s*[:–—-]\s*/i, '') || name
  }
  return { name, days: blocks.filter((b) => b.exercises.length > 0).map((b) => ({ name: b.name, exercises: b.exercises })) }
}

// ---------- Übungen zuordnen ----------

const STOP = new Set(['mit', 'am', 'an', 'der', 'die', 'das', 'und', 'im', 'auf', 'ohne', 'in', 'bei', 'for', 'with', 'the', 'a', 'of'])
const SYNONYMS: Record<string, string> = {
  kurzhanteln: 'kurzhantel', kh: 'kurzhantel', db: 'kurzhantel', dumbbell: 'kurzhantel', dumbbells: 'kurzhantel',
  langhanteln: 'langhantel', lh: 'langhantel', bb: 'langhantel', barbell: 'langhantel',
  kabelzug: 'kabel', cable: 'kabel', seilzug: 'kabel',
  machine: 'maschine', geraet: 'maschine', maschinen: 'maschine',
  smith: 'multipresse', smithmaschine: 'multipresse',
  ez: 'sz',
}

/** Wörter eines Namens: klein, ohne Umlaute/Satzzeichen, Gerätebegriffe vereinheitlicht */
export function nameTokens(name: string): string[] {
  const base = name
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
  return base
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !STOP.has(t))
    .map((t) => SYNONYMS[t] ?? t)
}

export const normalizedName = (name: string) => nameTokens(name).join(' ')

const tokenSimilarity = (a: string, b: string) => {
  if (a === b) return 1
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  if (short.length >= 4 && long.startsWith(short) && long.length - short.length <= 3) return 0.85
  // Singular/Plural mit Umlaut („Klimmzug“ ↔ „Klimmzüge“ → klimmzug ↔ klimmzuege)
  let common = 0
  while (common < short.length && short[common] === long[common]) common++
  return common >= 5 && common / long.length >= 0.7 ? 0.85 : 0
}

const EQUIPMENT_WORDS = new Set(['kurzhantel', 'langhantel', 'kabel', 'maschine', 'multipresse', 'sz', 'stange'])

function score(query: string[], candidate: string[]): number {
  if (query.length === 0 || candidate.length === 0) return 0
  let total = 0
  let nameHits = 0
  for (const q of query) {
    const best = Math.max(0, ...candidate.map((c) => tokenSimilarity(q, c)))
    total += best
    if (best > 0 && !EQUIPMENT_WORDS.has(q)) nameHits++
  }
  // Nur das Gerät stimmt überein (z. B. „… Kurzhantel“) → kein Treffer
  return nameHits === 0 ? 0 : total / Math.max(query.length, candidate.length)
}

export type MatchStatus = 'exact' | 'likely' | 'unknown'
export interface ExerciseMatch {
  status: MatchStatus
  best?: Exercise
  /** Bestplatzierte Kandidaten (absteigend) */
  candidates: Exercise[]
}

/** Findet die passendste Katalog-Übung zu einem Namen aus dem Text */
export function matchExercise(rawName: string, catalog: Exercise[]): ExerciseMatch {
  const q = nameTokens(rawName)
  const scored = catalog
    .filter((e) => !e.archivedAt)
    .map((e) => ({ e, s: score(q, nameTokens(e.name)) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || Number(b.e.isRecommended) - Number(a.e.isRecommended) || a.e.name.localeCompare(b.e.name, 'de'))
  const top = scored[0]
  if (!top || top.s < 0.45) return { status: 'unknown', candidates: scored.slice(0, 5).map((x) => x.e) }
  // Mehrere gleich gute Treffer (z. B. „Seitheben“ → Kabel/Kurzhantel/Maschine) bleiben unsicher
  const tied = scored.filter((x) => Math.abs(x.s - top.s) < 0.001).length > 1
  return { status: top.s >= 0.85 && !tied ? 'exact' : 'likely', best: top.e, candidates: scored.slice(0, 5).map((x) => x.e) }
}

// ---------- Vorschläge für neue Übungen ----------

const MUSCLE_HINTS: [RegExp, Muscle][] = [
  [/bizeps|curl/i, 'biceps'],
  [/trizeps|pushdown|skull|dips|french/i, 'triceps'],
  [/seitheben|lateral|seitliche/i, 'side_delts'],
  [/reverse|face\s?pull|hintere schulter|rear/i, 'rear_delts'],
  [/schulter|shoulder|military|arnold/i, 'front_delts'],
  [/brust|bankdr|fly|butterfly|chest|liegestütz|pec/i, 'chest'],
  [/latzug|klimmzug|pulldown|pull-?up|lat\b|pullover/i, 'lats'],
  [/rudern|row|shrug/i, 'upper_back'],
  [/rückenstrecker|hyperext|kreuzheben|good morning|unterer rücken/i, 'lower_back'],
  [/kniebeuge|squat|beinpresse|beinstrecker|ausfallschritt|lunge|hack/i, 'quads'],
  [/beinbeuger|leg curl|nordic|rumän|romanian/i, 'hamstrings'],
  [/hip thrust|glute|gesäß|kickback|abduktor/i, 'glutes'],
  [/adduktor/i, 'adductors'],
  [/wade|calf/i, 'calves'],
  [/bauch|crunch|plank|ab[- ]?wheel|sit-?up|beinheben|core/i, 'abs'],
  [/unterarm|handgelenk|wrist|farmer/i, 'forearms'],
]

export function guessMuscle(name: string): Muscle | null {
  return MUSCLE_HINTS.find(([re]) => re.test(name))?.[1] ?? null
}

export function guessEquipment(name: string): Equipment {
  const t = nameTokens(name)
  if (t.includes('kurzhantel')) return 'dumbbell'
  if (t.includes('langhantel')) return 'barbell'
  if (t.includes('kabel')) return 'cable'
  if (t.includes('multipresse')) return 'smith'
  if (t.includes('sz')) return 'ez_bar'
  if (t.includes('maschine')) return 'machine'
  if (/klimmzug|liegestütz|dips|plank|beinheben|nordic|ab[- ]?wheel|pull-?up|push-?up/i.test(name)) return 'bodyweight'
  return 'machine'
}

// ---------- Umwandlung ins Plan-Format ----------

export type Resolution =
  | { kind: 'existing'; exerciseId: string }
  | { kind: 'new'; name: string; muscle: Muscle; equipment: Equipment }
  | { kind: 'skip' }

export interface BuildDefaults {
  restCompoundSeconds: number
  restIsolationSeconds: number
}

export const DEFAULT_SETS = 3
export const DEFAULT_REPS: [number, number] = [8, 12]

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(n)))
const slug = (s: string) => nameTokens(s).join('_').slice(0, 60) || 'uebung'

/**
 * Baut aus Text-Plan und gewählten Zuordnungen eine importierbare Plan-Datei.
 * Fehlende Angaben bekommen sinnvolle Standardwerte (3 Sätze, 8–12 Wdh., Pause je Übungsart).
 */
export function buildPlanFile(plan: MdPlan, planName: string, resolve: (rawName: string) => Resolution, catalog: Exercise[], defaults: BuildDefaults): PlanFile {
  const byId = new Map(catalog.map((e) => [e.id, e]))
  const used = new Map<string, PlanFile['exercises'][number]>()

  const days: PlanFile['plan']['days'] = plan.days.map((day) => {
    const exercises: PlanFile['plan']['days'][number]['exercises'] = []
    for (const md of day.exercises) {
      const res = resolve(md.rawName)
      if (res.kind === 'skip') continue
      let key: string
      let category: Exercise['category'] = 'isolation'
      let weightStep = 2.5
      let time = false
      if (res.kind === 'existing') {
        const ex = byId.get(res.exerciseId)
        if (!ex) continue
        key = ex.key
        category = ex.category
        weightStep = ex.defaultWeightStep
        time = ex.type === 'time'
        used.set(key, { key, name: ex.name, primaryMuscle: ex.primaryMuscle, secondaryMuscles: ex.secondaryMuscles, equipment: ex.equipment, category: ex.category, type: ex.type, cue: ex.cue })
      } else {
        key = `import_${slug(res.name)}`
        used.set(key, { key, name: res.name, primaryMuscle: res.muscle, secondaryMuscles: [], equipment: res.equipment, category: 'isolation', type: res.equipment === 'bodyweight' ? 'reps' : 'weight_reps', cue: '' })
      }
      const [defMin, defMax] = time ? ([30, 60] as const) : DEFAULT_REPS
      const repMin = md.repMin ?? defMin
      const repMax = md.repMax ?? defMax
      exercises.push({
        exerciseKey: key,
        sets: clamp(md.sets ?? DEFAULT_SETS, 1, 20),
        repMin: clamp(Math.min(repMin, repMax), 1, 600),
        repMax: clamp(Math.max(repMin, repMax), 1, 600),
        targetRir: clamp(md.rir ?? 1, 0, 10),
        restSeconds: clamp(md.restSeconds ?? (category === 'compound' ? defaults.restCompoundSeconds : defaults.restIsolationSeconds), 0, 1800),
        weightStep,
        progressionTrigger: 'all_sets',
        weight: md.weight != null && !time ? clamp(md.weight * 4, -1200, 8000) / 4 : null,
        warmupSets: 0,
        supersetGroup: null,
        notes: '',
      })
    }
    return { name: day.name.slice(0, 120) || 'Tag', exercises: exercises.slice(0, 50) }
  })

  return {
    format: PLAN_FORMAT,
    version: PLAN_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    author: '',
    plan: { id: newId(), name: (planName.trim() || plan.name).slice(0, 120), days: days.filter((d) => d.exercises.length > 0).slice(0, 14) },
    exercises: [...used.values()],
  }
}

/** Erkennt, ob ein eingefügter Text ein Text-Plan ist (kein SzaneGym-Code und kein JSON) */
export function isTextPlan(input: string): boolean {
  const text = input.trim()
  return !!text && !text.startsWith('{') && !text.includes('SZANEGYM:')
}

export const KNOWN_MUSCLES: readonly Muscle[] = MUSCLES
export const KNOWN_EQUIPMENT: readonly Equipment[] = EQUIPMENT

// ---------- Prompt für Claude ----------

/** Text, den man in Claude einfügt, damit der Plan in genau dem Format zurückkommt, das die App liest */
export function buildClaudePrompt(exerciseNames: string[]): string {
  return [
    'Erstelle mir einen Trainingsplan für die Fitness-App SzaneGym. Gib NUR den Plan im folgenden Markdown-Format aus (ohne Text davor oder danach):',
    '',
    '# Name des Plans',
    '## Tag A – Oberkörper',
    '| Übung | Sätze | Wdh | Pause | Gewicht |',
    '|---|---|---|---|---|',
    '| Bankdrücken (Langhantel) | 3 | 6–10 | 2:30 | 60 kg |',
    '| Seitheben (Kabel) | 2 | 10–15 | 1:30 | – |',
    '',
    'Regeln:',
    '- Pro Trainingstag eine Überschrift mit ## und eine Tabelle.',
    '- Verwende die Übungsnamen exakt aus der Liste unten. Brauchst du eine Übung, die nicht dabei ist, schreib sie trotzdem hin – die App fragt dann nach.',
    '- Wdh als Bereich (z. B. 8–12); bei Halteübungen in Sekunden. Pause als m:ss.',
    '- Gewicht ist optional: lass es bei „–“, wenn du es nicht kennst. Bei Körpergewichtsübungen nur Zusatzgewicht (+10 kg) oder Unterstützung (−20 kg).',
    '',
    'Meine Wünsche an den Plan: [Ziel, Trainingstage pro Woche, verfügbare Geräte, Dauer pro Einheit, Besonderheiten eintragen]',
    '',
    'Verfügbare Übungen:',
    ...exerciseNames.map((n) => `- ${n}`),
  ].join('\n')
}

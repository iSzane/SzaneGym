// Geräte-Stufen teilen: kleine Datei mit Name und Gewichtsstufen – keine Trainingsdaten, keine Sitzhöhe.
import { z } from 'zod'
import { isoDay } from '@/lib/date'
import { normalizeWeights } from './machines'

export const MACHINES_FORMAT = 'szanegym.machines'
export const MACHINES_FILE_EXTENSION = '.szanegym-geraete'

const entry = z.object({
  catalogKey: z.string().max(80).optional(),
  name: z.string().min(1).max(120),
  brand: z.string().max(80).default(''),
  series: z.string().max(80).optional(),
  kind: z.enum(['selectorized', 'plate_loaded', 'other']).default('other'),
  exerciseKeys: z.array(z.string()).default([]),
  weights: z.array(z.number()).max(200).default([]),
  addOns: z.array(z.number()).max(4).optional(),
  baseWeight: z.number().min(0).max(500).optional(),
})

const fileSchema = z.object({ format: z.literal(MACHINES_FORMAT), version: z.literal(1), machines: z.array(entry).max(300) })
export type MachinesFile = z.infer<typeof fileSchema>

export class MachinesFileError extends Error {}

export function buildMachinesFile(machines: { catalogKey?: string; name: string; brand: string; series?: string; kind: 'selectorized' | 'plate_loaded' | 'other'; exerciseKeys: string[]; weights: number[]; addOns?: number[]; baseWeight?: number }[]): MachinesFile {
  return {
    format: MACHINES_FORMAT,
    version: 1,
    machines: machines.map(({ catalogKey, name, brand, series, kind, exerciseKeys, weights, addOns, baseWeight }) => ({ catalogKey, name, brand, series, kind, exerciseKeys, weights, addOns, baseWeight })),
  }
}

export function parseMachinesFile(text: string): MachinesFile {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new MachinesFileError('Das ist keine gültige Geräte-Datei.')
  }
  const head = json as { format?: unknown }
  if (head?.format !== MACHINES_FORMAT) throw new MachinesFileError('Das ist keine SzaneGym-Geräte-Datei.')
  const r = fileSchema.safeParse(json)
  if (!r.success) throw new MachinesFileError('Die Geräte-Datei ist beschädigt oder aus einer neueren App-Version.')
  return { ...r.data, machines: r.data.machines.map((m) => ({ ...m, weights: normalizeWeights(m.weights) })) }
}

export const machineFileName = (at = new Date()) => `szanegym-geraete-${isoDay(at)}${MACHINES_FILE_EXTENSION}`

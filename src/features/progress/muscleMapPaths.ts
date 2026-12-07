// Pfade der Muskel-Map (Entwurf „Variante 2 · Anatomie“ aus Claude Design).
// Nur die linke Bildhälfte (Mitte x = 100, viewBox 0 0 200 432) – die rechte wird gespiegelt.
// Ohne muscle = nicht erfasster Körperteil (neutral grau).
import type { Muscle } from '@/db/types'

export interface BodyPath {
  d: string
  muscle?: Muscle
  /** etwas transparenter (seitlicher Bauch gehört zu „Bauch“, ist aber nur Nebenschauplatz) */
  faint?: boolean
}

export const FRONT_HALF: BodyPath[] = [
  { d: 'M88 58 Q88 50 90 44 L100 44 L100 60 Z' },
  { muscle: 'upper_back', d: 'M90 58 Q78 62 66 66 L72 71 Q84 67 94 63 Z' },
  { muscle: 'side_delts', d: 'M66 66 Q52 67 46 79 Q42 90 44 101 Q49 93 55 87 Q60 77 66 70 Z' },
  { muscle: 'front_delts', d: 'M67 69 Q61 78 57 88 Q54 96 56 103 Q64 97 70 89 Q74 79 73 71 Z' },
  { muscle: 'chest', d: 'M99 70 L75 72 Q67 84 62 100 Q70 113 84 115 Q95 115 99 109 Z' },
  { muscle: 'biceps', d: 'M48 104 Q42 118 42 134 Q44 146 50 151 Q56 141 58 127 Q58 112 54 102 Z' },
  { muscle: 'forearms', d: 'M43 153 Q35 170 31 192 Q29 205 31 214 L39 214 Q45 196 49 180 Q53 166 52 155 Z' },
  { d: 'M30 216 Q24 222 25 232 Q27 242 33 243 Q39 240 40 230 Q40 220 39 216 Z' },
  { muscle: 'abs', d: 'M85 119 L70 112 Q64 128 66 150 Q70 170 80 182 L86 182 Z', faint: true },
  { muscle: 'abs', d: 'M88 118 L98.6 118 L98.6 131 L88 131 Q87 124 88 118 Z' },
  { muscle: 'abs', d: 'M88 133 L98.6 133 L98.6 146 L88 146 Z' },
  { muscle: 'abs', d: 'M88 148 L98.6 148 L98.6 161 L88.5 161 Z' },
  { muscle: 'abs', d: 'M89 163 L98.6 163 L98.6 186 Q92 184 89 178 Z' },
  { d: 'M86 184 L67 178 Q62 187 64 196 L99 200 L99 188 Z' },
  { muscle: 'quads', d: 'M64 197 Q56 221 56 250 Q58 276 64 292 L72 290 Q70 260 72 230 Q72 210 70 199 Z' },
  { muscle: 'quads', d: 'M72 201 Q86 207 88 221 Q88 254 84 282 L74 291 Q71 262 72 230 Z' },
  { muscle: 'quads', d: 'M84 263 Q94 271 92 290 Q86 298 77 296 Q80 280 84 263 Z' },
  { muscle: 'adductors', d: 'M89 205 Q99 211 99 223 L97 257 Q91 247 89 233 Z' },
  { d: 'M66 296 Q70 292 78 293 Q88 296 88 306 Q84 314 76 314 Q67 312 66 304 Z' },
  { muscle: 'calves', d: 'M68 317 Q62 331 62 350 Q64 366 68 374 Q68 346 70 319 Z' },
  { d: 'M71 318 Q67 342 69 370 L74 396 L78 396 Q78 360 77 318 Z' },
  { muscle: 'calves', d: 'M79 316 Q89 324 89 347 Q87 368 80 384 Q77 360 77 334 Z' },
  { d: 'M67 400 L81 400 Q85 412 83 421 L60 421 Q58 412 67 400 Z' },
]

export const BACK_HALF: BodyPath[] = [
  { d: 'M89 56 Q89 48 91 44 L100 44 L100 52 Z' },
  { muscle: 'upper_back', d: 'M100 47 L91 51 Q82 60 66 66 Q77 72 86 80 Q94 100 100 122 Z' },
  { muscle: 'side_delts', d: 'M51 72 Q44 82 44 99 Q48 95 53 90 Z' },
  { muscle: 'rear_delts', d: 'M66 66 Q57 68 52 76 Q50 84 53 92 Q61 86 68 80 Q72 74 70 68 Z' },
  { muscle: 'upper_back', d: 'M70 81 Q80 85 88 93 Q85 101 75 103 Q68 95 70 81 Z' },
  { muscle: 'lats', d: 'M72 105 Q86 105 96 121 L96 134 Q89 147 79 157 Q70 148 66 131 Q66 115 72 105 Z' },
  { muscle: 'lower_back', d: 'M98 139 L100 139 L100 186 L86 186 Q84 168 90 154 Q94 146 98 139 Z' },
  { muscle: 'triceps', d: 'M48 99 Q42 115 42 132 Q44 146 50 151 Q58 139 58 123 Q58 109 54 99 Z' },
  { muscle: 'forearms', d: 'M43 153 Q35 170 31 192 Q29 205 31 214 L39 214 Q45 196 49 180 Q53 166 52 155 Z' },
  { d: 'M30 216 Q24 222 25 232 Q27 242 33 243 Q39 240 40 230 Q40 220 39 216 Z' },
  { muscle: 'glutes', d: 'M99 189 L75 185 Q64 195 64 213 Q68 231 84 235 Q96 233 99 223 Z' },
  { muscle: 'hamstrings', d: 'M66 236 Q60 262 62 289 L72 297 Q74 267 78 241 Z' },
  { muscle: 'hamstrings', d: 'M80 241 Q92 245 94 263 Q92 285 84 299 L74 297 Q76 267 80 241 Z' },
  { muscle: 'adductors', d: 'M95 237 L99 237 L97 263 Q93 253 95 237 Z' },
  { d: 'M66 300 Q72 296 78 297 Q88 300 88 308 Q84 314 76 314 Q67 312 66 306 Z' },
  { muscle: 'calves', d: 'M67 316 Q60 332 62 353 Q66 373 75 381 Q77 352 76 317 Z' },
  { muscle: 'calves', d: 'M78 316 Q88 324 89 347 Q87 371 78 383 Q78 350 78 317 Z' },
  { d: 'M73 385 L80 385 L79 400 L74 400 Z' },
  { d: 'M67 400 L81 400 Q85 412 83 421 L60 421 Q58 412 67 400 Z' },
]

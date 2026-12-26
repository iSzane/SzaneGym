// zod baut Prüfungen sonst per „new Function“ – das verbietet unsere Content-Security-Policy (scripts/csp.ts).
// Muss vor allen Schemas geladen werden, deshalb als erster Import in main.tsx.
import { z } from 'zod'

z.config({ jitless: true })

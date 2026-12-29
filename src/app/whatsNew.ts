/**
 * „Neu in dieser Version“ – 2 bis 5 Punkte je Minor-Version, so geschrieben, dass man sie beim Training versteht.
 * Quelle ist der Abschnitt „Neu“ im CHANGELOG.md. Reine Fehlerbehebungen (0.40.1) bekommen keinen Eintrag.
 */
export const WHATS_NEW: Record<string, string[]> = {
  '0.42.0': [
    'Sitzhöhe eintragen: im Training über ⋮ → „Sitzhöhe“, auch wenn der Übung kein Gerät zugeordnet ist.',
    'Die Sitzhöhe steht danach immer oben bei der Übung, antippen zum Ändern.',
    'Kürzere Übungsnamen: Die Ausführung (Maschine, Kabel, Kurzhantel …) steht jetzt klein unter dem Titel.',
    'Zu den letzten Trainings einer Übung siehst du klein daneben die Gesamtsumme.',
  ],
  '0.41.0': [
    'Geschafft ist geschafft: Das höchste Gewicht, mit dem du die Mindest-Wdh. schaffst, ist deine neue Basis, an jedem Trainingstag.',
    'Gewicht, Gewichtsschritt und Gerät stellst du einmal ein, sie gelten an allen Tagen mit der Übung.',
    'Der Verlauf im Training zeigt auch, was du zuletzt an diesem Trainingstag gemacht hast.',
    'Wechselst du das Gerät, führt die App dort ein eigenes Gewicht.',
  ],
  '0.40.0': [
    'Vertippt beim Löschen? Sätze, Planübungen und Körperdaten holst du 5 Sekunden lang mit „Rückgängig“ zurück.',
    'Datum, Beginn und Dauer eines Trainings lassen sich nachträglich ändern: Training in der Historie öffnen und das Datum antippen.',
    'Das geschätzte Trainingsende ist genauer und springt nicht mehr.',
    'Häkchen und Knöpfe im Training sind leichter zu treffen.',
    'Gewichtsschritte bis 20 kg und passende Schritte für lbs.',
  ],
}

const KEY = 'szanegym.lastSeenVersion'
const minor = (v: string): number => {
  const [a = 0, b = 0] = v.split('.').map(Number)
  return a * 10_000 + b
}

/** Punkte aller Minor-Versionen nach `seen` bis einschließlich `current`, neueste zuerst. Reine Patch-Updates: nichts. */
export function notesSince(seen: string, current: string, notes = WHATS_NEW): string[] {
  return Object.keys(notes)
    .filter((v) => minor(v) > minor(seen) && minor(v) <= minor(current))
    .sort((a, b) => minor(b) - minor(a))
    .flatMap((v) => notes[v]!)
}

/** Punkte der neuesten Version, zu der es etwas gibt (für „Einstellungen → Info“) */
export function latestNotes(current: string, notes = WHATS_NEW): string[] {
  const newest = Object.keys(notes)
    .filter((v) => minor(v) <= minor(current))
    .sort((a, b) => minor(b) - minor(a))[0]
  return newest ? notes[newest]! : []
}

export function lastSeenVersion(): string | null {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function markVersionSeen(version: string = __APP_VERSION__): void {
  try {
    localStorage.setItem(KEY, version)
  } catch {
    /* Speicher gesperrt: dann erscheint der Hinweis eben noch einmal */
  }
}

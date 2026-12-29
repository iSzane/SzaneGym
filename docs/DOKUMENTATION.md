# SzaneGym – Technische Dokumentation

| | |
|---|---|
| **Produkt** | SzaneGym – Offline-Trainings-App für Krafttraining |
| **Stand** | Version 0.42.0, 29.12.2026 |
| **Plattformen** | Android (native App über Capacitor) · iPhone (Web-App/PWA über GitHub Pages, siehe 8.3) |
| **Codebasis** | eine gemeinsame TypeScript/React-Codebasis für beide Plattformen |
| **Zielgruppe dieses Dokuments** | Entwickler, technisch Interessierte, künftige Mitwirkende |

---

## Inhalt

1. [Überblick](#1-überblick)
2. [Technologie-Stack](#2-technologie-stack)
3. [Architektur](#3-architektur)
4. [Datenmodell](#4-datenmodell)
5. [Kernlogiken im Detail](#5-kernlogiken-im-detail)
   - 5.1 [Ablauf eines Trainings](#51-ablauf-eines-trainings)
   - 5.2 [Autoprogression (Doppelte Progression)](#52-autoprogression-doppelte-progression)
   - 5.3 [Geräte und Gewichtsstufen](#53-geräte-und-gewichtsstufen)
   - 5.4 [Übungsarten: Gewicht, Körpergewicht, Halten](#54-übungsarten-gewicht-körpergewicht-halten)
   - 5.5 [Startgewicht für neue Übungen](#55-startgewicht-für-neue-übungen)
   - 5.6 [Aufwärmsätze](#56-aufwärmsätze)
   - 5.7 [Mitwachsendes Plangewicht](#57-mitwachsendes-plangewicht)
   - 5.8 [Persönliche Rekorde](#58-persönliche-rekorde)
   - 5.9 [Kennzahlen: Volumen, Leistung, Serie](#59-kennzahlen-volumen-leistung-serie)
   - 5.10 [Muskel-Map und Muskel-Empfehlungen](#510-muskel-map-und-muskel-empfehlungen)
   - 5.11 [Nächster Trainingstag](#511-nächster-trainingstag)
   - 5.12 [Pausentimer und Bildschirm-Sperre](#512-pausentimer-und-bildschirm-sperre)
6. [Funktionen nach Bereichen](#6-funktionen-nach-bereichen)
7. [Teilen, Import, Export und Datensicherung](#7-teilen-import-export-und-datensicherung)
8. [Plattformen, Build und Auslieferung](#8-plattformen-build-und-auslieferung)
9. [Qualitätssicherung](#9-qualitätssicherung)
10. [Entwicklungsregeln und Konventionen](#10-entwicklungsregeln-und-konventionen)
11. [Glossar](#11-glossar)

---

## 1. Überblick

SzaneGym ist eine Trainings-App für Krafttraining im Fitnessstudio. Man legt Trainingspläne mit Trainingstagen an, trainiert im „Gym-Modus“ Satz für Satz und bekommt für jedes Training automatisch Vorschläge, wie viel Gewicht und wie viele Wiederholungen als Nächstes dran sind. Dazu kommen Auswertungen (Fortschritt, Rekorde, Muskelvolumen), ein Gerätekatalog mit den echten Gewichtsstufen der Maschinen im Studio, Körperdaten und optional Ausdauertraining.

### Leitprinzipien

| Prinzip | Umsetzung |
|---|---|
| **Offline zuerst** | Alle Daten liegen lokal auf dem Gerät (IndexedDB). Die App braucht nie Internet – nur fürs Aktualisieren des Gerätekatalogs und für App-Updates auf dem iPhone. |
| **Kein Server, keine Konten** | Es gibt kein Backend und keine Anmeldung. Daten verlassen das Gerät nur, wenn der Nutzer selbst teilt oder sichert. |
| **Jeder Satz sofort gespeichert** | Ein abgehakter Satz steht sofort in der Datenbank. Absturz, Akku leer oder App-Wechsel kosten nichts. |
| **Verlauf ist unveränderlich gegenüber Planänderungen** | Ein Training speichert eine Momentaufnahme der Plan-Vorgaben. Spätere Planänderungen verfälschen alte Trainings nicht. |
| **Nachvollziehbare Vorschläge** | Jeder Vorschlag hat eine gespeicherte Begründung, die die App in Worten erklärt („Warum?“). |
| **Eine Codebasis** | Android-App und iPhone-Web-App sind derselbe Code; nur eine kleine Plattform-Schicht unterscheidet sie. |

---

## 2. Technologie-Stack

### Laufzeit

| Bereich | Technologie | Zweck |
|---|---|---|
| Sprache | **TypeScript** (strikt) | Typsicherheit im gesamten Code |
| UI | **React 19** | Komponenten, Zustand, Darstellung |
| Routing | **React Router 8** | Seiten und Navigation (Browser-Router mit Basis-Pfad) |
| Styling | **Tailwind CSS 4** | Utility-CSS, dunkles Design, Design-Tokens als CSS-Variablen |
| Schrift | **Inter Variable** (`@fontsource-variable/inter`) | lokal eingebettet, funktioniert offline |
| Symbole | **lucide-react** + eigene SVG-Symbole | Oberfläche, Tages-Symbole, Muskel-Map |
| Datenbank | **Dexie 4** (über IndexedDB) | lokale, transaktionale Datenhaltung |
| Reaktive Abfragen | **dexie-react-hooks** (`useLiveQuery`) | Oberfläche aktualisiert sich automatisch bei Datenänderungen |
| Globaler UI-Zustand | **zustand** | Pausentimer, Toasts, wartende Teilen-Vorgänge |
| Validierung | **zod 4** | Prüfung von Backup-, Plan-, Geräte- und Katalog-Dateien |
| Kompression | **fflate** | gzip für Plan-Codes (WhatsApp-tauglicher Text) |
| Drag & Drop | **@dnd-kit** | Sortieren von Tagen, Übungen und Übungen im Training |
| Native Brücke | **Capacitor 9** | Android-Hülle, Plugins: App, Clipboard, Filesystem, Share |
| PWA (iPhone) | **vite-plugin-pwa** (Workbox) | Service Worker, Offline-Cache, Web-App-Manifest, Update-Hinweis – Details in [8.3](#83-iphone-lösung-web-app-pwa-im-detail) |
| PDF | eigener minimaler PDF-Schreiber (`src/domain/pdf.ts`) | Berichte ohne Bibliothek, offline |

### Entwicklung und Build

| Werkzeug | Zweck |
|---|---|
| **Vite 8** | Entwicklungsserver und Produktions-Build |
| **Vitest 5** | Unit- und Oberflächentests |
| **Testing Library** + **jsdom** | Oberflächentests wie ein echter Nutzer (Klicks, Rollen, Beschriftungen) |
| **fake-indexeddb** | echte Dexie-Datenbank im Test, ohne Browser |
| **oxlint** | Linter (Warnungen gelten als Fehler) |
| **@vite-pwa/assets-generator** + **sharp** | App-Icons in allen Größen |
| **Gradle / Android SDK** | Bau der Android-APK |
| **GitHub Actions + GitHub Pages** | automatisches Testen, Bauen und Veröffentlichen der iPhone-Web-App |

---

## 3. Architektur

### 3.1 Schichten

Der Code ist in klar getrennte Schichten aufgeteilt. Abhängigkeiten zeigen nur nach unten.

```
┌────────────────────────────────────────────────────────────┐
│ app/         Routing, Layout mit Tab-Leiste, Update-Hinweis │
├────────────────────────────────────────────────────────────┤
│ features/    Bildschirme und Dialoge je Fachbereich         │
│              training · workout · plans · exercises ·       │
│              history · progress · machines · cardio · body ·│
│              share · settings                               │
├────────────────────────────────────────────────────────────┤
│ components/  wiederverwendbare UI-Bausteine                 │
│              (Sheet, Stepper, NumberInput, SortableList …)  │
├──────────────────────────────┬─────────────────────────────┤
│ db/          Datenzugriff     │ platform/   Plattform-Weiche │
│ (Dexie, Abfragen, Abläufe)    │ (Android ↔ Web: Teilen,     │
│                               │  Dateien, Zurück-Taste …)   │
├──────────────────────────────┴─────────────────────────────┤
│ domain/      reine Fachlogik ohne Datenbank und ohne UI     │
│              Progression, Lasten, Geräte, Formate, Statistik│
├────────────────────────────────────────────────────────────┤
│ lib/         kleine Hilfen: IDs, Formatierung, Beschriftung,│
│              Symbolkataloge                                 │
└────────────────────────────────────────────────────────────┘
```

| Ordner | Inhalt | Regel |
|---|---|---|
| `src/domain/` | Progression, Startgewicht, Lasten, Gerätestufen, Teilen-Format, Backup-Format, Text-Import, Cardio, Muskel-Empfehlungen, PDF | **reine Funktionen**: keine Datenbank, keine UI – darum leicht testbar |
| `src/db/` | Dexie-Schema, Typen, Einstellungen, Seed, Abläufe (Training starten/beenden, Rekorde, Statistik) | einzige Schicht, die die Datenbank kennt; jede Funktion nimmt optional eine DB-Instanz (für Tests) |
| `src/platform/` | `isNative()`, Teilen, Dateizugriff, automatische Sicherung, Android-Zurück-Taste, eingehende Dateien | **einziger Ort**, der wissen darf, ob die App als Android-App oder im Browser läuft |
| `src/features/` | Seiten und Dialoge | holen Daten per `useLiveQuery`, rufen Funktionen aus `db/` auf |
| `src/components/` | UI-Bausteine | ohne Fachlogik |

### 3.2 Datenfluss

1. Eine Seite liest Daten reaktiv mit `useLiveQuery(() => …)`.
2. Eine Nutzeraktion ruft eine Funktion in `db/` auf (z. B. `completeSet`).
3. Diese schreibt in IndexedDB – meist in einer Transaktion.
4. Dexie meldet die Änderung, alle betroffenen `useLiveQuery`-Abfragen laufen neu, die Oberfläche aktualisiert sich.

Es gibt deshalb keinen zentralen Datenspeicher im Arbeitsspeicher, den man synchron halten müsste: **die Datenbank ist die einzige Quelle der Wahrheit.**

Im laufenden Training (`useRunningWorkout`) sind es bewusst zwei Abfragen: das Training selbst und der Verlauf früherer Trainings. Der Verlauf wird nur einmal je Übung geladen, nicht bei jeder Eingabe. Die Uhr läuft nur im `TimePanel`, damit nicht jede Sekunde die ganze Seite neu gezeichnet wird.

### 3.3 Startablauf (`src/main.tsx`)

1. **`ensureSeed`** – legt die eingebauten Übungen an bzw. aktualisiert sie, wenn die Seed-Version gestiegen ist (siehe 10.).
2. **`ensureDefaultPlan`** – beim allerersten Start wird der Standardplan „OK / UK“ angelegt und aktiviert (nur einmal; wer ihn löscht, bekommt ihn nicht wieder).
3. **`markTutorialForExistingUsers`** – wer beim Update schon Trainings hat, bekommt den Rundgang nicht ungefragt (setzt nur das neue Feld `tutorialDone`).
4. Schlägt die Datenbank fehl, erscheint die Fehlerseite (`src/app/ErrorScreen.tsx`) mit „Neu laden“ und „Backup sichern“. Dieselbe Seite fängt auch Anzeigefehler einzelner Seiten ab (`errorElement` des Routers); ein bereitliegendes App-Update lässt sich dort ebenfalls laden.
5. **`requestPersistentStorage`** – bittet den Browser, die Daten nicht automatisch zu löschen (wichtig auf dem iPhone).
6. Die App wird gerendert.
7. Im Hintergrund: **`runAutoBackupIfDue`** (Android: Sicherung alle 7 Tage) und **`syncPlanStartWeights`** (Plangewichte auf aktuellen Stand bringen, siehe 5.7).

### 3.4 Navigation

Fünf Haupt-Tabs unten, optional ein sechster:

| Tab | Pfad | Inhalt |
|---|---|---|
| Training | `/` | Startseite: Woche, Kennzahlen, nächster Trainingstag, Training starten |
| Historie | `/history` | alle abgeschlossenen Trainings |
| Pläne | `/plans` | Pläne, Tage, Übungen, Vorlagen |
| Muskeln | `/muscles` | Muskel-Map und Empfehlungen |
| Fortschritt | `/progress` | Übersicht, Übungen, Kennzahlen, Körper |
| Ausdauer | `/cardio` | nur wenn in den Einstellungen eingeschaltet |

Der Gym-Modus (`/workout`) läuft im Vollbild ohne Tab-Leiste. Tab-Wechsel ersetzen den Verlaufseintrag, damit „Zurück“ nicht durch alle Tabs wandert. Auf Android schließt die Zurück-Taste zuerst offene Dialoge (Stapel von Overlays), erst dann wird navigiert; ohne vorherigen Eintrag führt sie zur sinnvollen Elternseite.

---

## 4. Datenmodell

### 4.1 Grundsätze

- **Gewichte werden intern immer in kg gespeichert.** Die Einheit „lbs“ ist nur eine Anzeige-Umrechnung.
- **IDs sind UUID v4** (`crypto.randomUUID`, mit Fallback für unsichere Kontexte wie das lokale Netz).
- Eingebaute Übungen haben feste IDs `ex_<key>`, damit Updates dieselbe Zeile überschreiben.
- **Momentaufnahmen:** Ein Training kopiert die Plan-Vorgaben (Wdh.-Bereich, Pause, Schritt, Gerätestufen) in die Trainingsübung. Der Verlauf bleibt dadurch korrekt, auch wenn der Plan später geändert oder gelöscht wird.

### 4.2 Tabellen

| Tabelle | Inhalt | Wichtige Felder |
|---|---|---|
| `exercises` | Übungskatalog (eingebaut + eigene) | `key` (stabil, eindeutig), `primaryMuscle`, `secondaryMuscles`, `equipment`, `category` (Grund-/Isolationsübung), `type` (`weight_reps`/`reps`/`time`), `defaultWeightStep`, `isRecommended`, `isCustom`, `archivedAt` |
| `plans` | Trainingspläne | `name`, `author`, `importedFrom`, `updatedAt`, `archivedAt` |
| `planDays` | Trainingstage eines Plans | `name`, `shortLabel`, `labelColor`, `icon`, `orderIndex` |
| `planExercises` | Übungen eines Tages mit Vorgaben | `sets`, `repMin`, `repMax`, `targetRir`, `restSeconds`, `weightStep`, `startWeight`, `startWeightSetAt`, `warmupSets`, `setPlans`, `supersetGroup`, `machineId`, `notes` |
| `workouts` | Trainings | `startedAt`, `endedAt` (leer = läuft), `planDayId`, `notes`, `rating`, `ratingNote`, `plannedSets` |
| `workoutExercises` | Übungen eines Trainings | Momentaufnahme der Vorgaben, Vorschlag (`suggestionType`, `suggestionWeight`, `suggestionReps`, `suggestionReason`, `suggestionAccepted`), `previousWeight`, `estimatedStart`, `skipped`, `note`, `weightSteps` (ältere Zeilen enthalten noch ein ungenutztes `baseWeight`) |
| `workoutSets` | Sätze | `setType` (`warmup`/`working`/`drop`), `targetWeight`, `targetReps`, `actualWeight`, `actualReps`, `rir`, `draftWeight`/`draftReps`/`draftRir` (Eingabe in einem noch offenen Satz), `completedAt` (leer = offen) |
| `personalRecords` | Rekordverlauf | `type` (`e1rm`/`max_weight`), `value`, `workoutSetId`, `achievedAt` |
| `bodyEntries` | Körperdaten, max. ein Eintrag pro Tag | `date` (Tagesbeginn, eindeutig), `weight`, `bodyFat`, `waist`, `muscleMass` |
| `machines` | „Meine Geräte“ | `catalogKey`, `kind` (Steckgewicht/Scheiben/sonstige), `weights` (Stufen), `addOns` (Zusatzstifte), `baseWeight` (Eigengewicht), `certified`, `seatHeight`, `exerciseKeys` |
| `cardioSessions` | Ausdauereinheiten | `type`, `minutes`, `intensity`, `avgHr`, `rpe`, `distanceKm` |
| `settings` | Einstellungen als Schlüssel/Wert | siehe 6.9 |

### 4.3 Beziehungen

```
Plan 1──n PlanDay 1──n PlanExercise n──1 Exercise
                                   └──0..1 Machine

Workout 1──n WorkoutExercise 1──n WorkoutSet
   │              └──n──1 Exercise
   └──0..1 PlanDay (welcher Tag trainiert wurde)

PersonalRecord n──1 Exercise, verweist auf den WorkoutSet, der den Rekord erzielt hat
```

### 4.4 Schema-Versionen

| Version | Änderung |
|---|---|
| 1 | Grundschema: Übungen, Pläne, Tage, Planübungen, Trainings, Sätze, Rekorde, Einstellungen |
| 2 | `bodyEntries` (Körperdaten) |
| 3 | `machines` (Gerätekatalog) |
| 4 | `cardioSessions` (Ausdauer) |

Neue Felder ohne Index (z. B. `PlanDay.icon`) brauchen keine neue Schema-Version – IndexedDB speichert beliebige Objektfelder.

### 4.5 Muskelgruppen

16 Gruppen: Brust, Latissimus, oberer Rücken, unterer Rücken, vordere/seitliche/hintere Schulter, Bizeps, Trizeps, Unterarme, Quadrizeps, Beinbeuger, Gesäß, Adduktoren, Waden, Bauch. Die Feinheit ist bewusst so gewählt (keine Unterteilung wie „obere Brust“).

---

## 5. Kernlogiken im Detail

### 5.1 Ablauf eines Trainings

#### Start (`startWorkout`)

1. Läuft schon ein Training, wird dieses zurückgegeben (es kann immer nur eines laufen). Doppeltes Antippen von „Training starten“ teilt sich denselben Startvorgang, und beim Schreiben wird noch einmal geprüft, ob inzwischen ein Training läuft.
2. Für jede Planübung des Tages (`buildWorkoutExercise`):
   1. **Historie laden:** die letzten zwei abgeschlossenen Trainings dieser Übung, nur erledigte Arbeitssätze. Trainings, in denen nur Aufwärmsätze gemacht wurden, zählen nicht. Kommt die Übung in einem Training mehrfach vor, gilt das als **ein** Training (alle Sätze zusammen).
   2. **Übungsart und Körpergewicht** bestimmen (siehe 5.4).
   3. **Gerätestufen** laden, falls der Planübung ein Gerät zugeordnet ist (siehe 5.3).
   4. **Vorschlag berechnen** mit `suggestNext` (siehe 5.2).
   5. Sind Empfehlungen ausgeschaltet: stattdessen dasselbe Gewicht und dieselben Wdh. wie zuletzt.
   6. **Von Hand eingestelltes Gewicht** hat Vorrang, wenn es nach dem letzten Training gesetzt wurde (siehe 5.7).
   7. Noch nie trainiert und kein Startgewicht: **Startgewicht schätzen** (siehe 5.5).
   8. **Sätze anlegen:** zuerst Aufwärmsätze (5.6), dann die Arbeitssätze mit Zielgewicht und Ziel-Wdh. Gibt es Einzelvorgaben je Satz (`setPlans`), gelten diese: ein fest vorgegebenes Gewicht (`fixedWeight`) mit Wdh.-Ziel am oberen Ende, sonst der Vorschlag innerhalb des Satz-Bereichs. Sind alle Gewichte fest vorgegeben, entfällt der Gewichtsvorschlag (der Plan weist darauf hin). „Pro Satz anpassen“ beginnt mit automatischen Gewichten.
3. Training, Übungen und Sätze werden **in einer Transaktion** geschrieben.

#### Während des Trainings

| Aktion | Verhalten |
|---|---|
| Satz abhaken (`completeSet`) | speichert Gewicht, Wdh., optional RIR und den Zeitpunkt. Wurde das Gewicht eines **Arbeitssatzes** geändert, übernehmen es die folgenden offenen Arbeitssätze, die bisher dasselbe Gewicht hatten – bewusst andere Satzgewichte (100/90/80) bleiben stehen; Aufwärmsätze haben eigene Gewichte und wirken sich auf nichts anderes aus. Eine Korrektur behält den ursprünglichen Zeitpunkt. |
| Eingabe pro Satz (`saveSetDraft`) | Jede Eingabe (Gewicht, Wdh., RIR) wird sofort beim jeweiligen Satz gemerkt, auch ohne Abhaken. So lassen sich Sätze unterschiedlich einstellen (z. B. Satz 1: 20 kg, Satz 2: 18 kg), ohne dass ein Wechsel zum anderen Satz die Eingabe verwirft. Offene Sätze mit Eingabe zeigen sie blass in der Ergebnis-Spalte. Vorrang beim Öffnen und beim direkten Abhaken (`openSetValues`): eigene Eingabe → bisheriges Ergebnis (wieder geöffneter Satz) → Ziel. Die Gewichtsübernahme beim Abhaken ändert nur das Ziel der folgenden Sätze, nie deren eigene Eingabe. Beim Abhaken wird die Eingabe zum Ergebnis; nur antippen und verlassen gilt nicht als Eingabe. |
| Gewicht fehlt | Bei Gewichtsübungen ohne bekanntes Gewicht (erstes Mal, kein Vorschlag) lässt sich ein Arbeitssatz erst abhaken, wenn ein Gewicht eingetragen ist – auch eine bewusste 0. So landet kein stilles „0 kg“ im Verlauf, das alle späteren Vorschläge verfälschen würde. |
| Satz wieder öffnen | Haken entfernen, Satz bearbeitbar; das bisherige Ergebnis bleibt stehen, bis etwas anderes eingetragen wird |
| Satz / Aufwärmsatz hinzufügen | neuer Satz übernimmt Gewicht und Wdh. des letzten; Aufwärmsatz kommt hinter die vorhandenen Aufwärmsätze, alle offenen werden neu verteilt (5.6) |
| Vorschlag annehmen / verwerfen | Annehmen setzt Vorschlagsgewicht und Ziel-Wdh. auf alle offenen Arbeitssätze; im Plan fest vorgegebene Satzgewichte bleiben in beiden Fällen unverändert. Verwerfen: gleiches Gewicht wie zuletzt, je Satz eine Wdh. mehr als zuletzt. Offene Aufwärmsätze werden jeweils neu berechnet. |
| Übung hinzufügen | spontan ans Ende; Vorgaben aus dem Plan, in dem die Übung zuletzt vorkam (aktiver Plan zuerst), sonst Standardwerte |
| Übung tauschen | nur ohne erledigte Sätze; steht die neue Übung schon in einem Plan, gelten deren Vorgaben, sonst bleiben Satzzahl, Wdh.-Bereich, Pause und Aufwärmsätze erhalten |
| Übung überspringen / entfernen | Überspringen markiert die Übung; Entfernen nur ohne erledigte Sätze |
| Reihenfolge ändern | per Drag & Drop |
| Notiz zur Übung | wird beim nächsten Training dieser Übung wieder angezeigt |
| Rekord-Hinweis | schon beim Abhaken: übertrifft ein Satz das bisherige beste geschätzte 1RM oder die höchste Last (früher und heute), erscheint „🏆 Neuer persönlicher Rekord!“ |
| Trend je Übung | Pfeil mit Prozent rechts neben dem Namen: Satz 1 gegen Satz 1, Satz 2 gegen Satz 2 …, davon der Durchschnitt (`compareSets`). Es zählen nur erledigte Sätze, die es beide Male gab. |
| Mehr Sätze beim letzten Mal | Hinweis „Letztes Mal +x weitere Sätze“ unter der Tabelle; sie zählen nicht im Trend |
| Vergleich je Satz | Änderungen gegenüber dem gleichen Satz vom letzten Mal werden eingefärbt; Wdh. nur bei gleichem Gewicht (mehr Gewicht mit weniger Wdh. ist keine Verschlechterung) |

Ist die letzte Übung fertig (oder die letzte offene übersprungen), fragt die App, ob das Training beendet werden soll. Die offenen Sätze werden dafür **aus der Datenbank** gelesen, damit auch schnelles Abhaken zuverlässig erkannt wird.

#### Beenden (`finishWorkout`)

In einer Transaktion:

0. Ist das Training schon beendet (z. B. doppelt auf „Beenden“ getippt), passiert nichts mehr.
1. **Offene Sätze werden gelöscht**, Übungen ohne einen einzigen erledigten Satz ebenfalls.
2. Die Zahl der geplanten Sätze wird gespeichert (für „x/y Sätze“ in der Historie).
3. **Rekorde** werden je Übung aktualisiert (siehe 5.8).
4. Wurde **kein einziger Satz** erledigt, wird das ganze Training gelöscht.
5. Bewertung (1–5 Sterne), Begründung und Notiz werden gespeichert.
6. **Beenden vergessen:** Liegt der letzte Satz mehr als eine Stunde zurück, gilt er als Trainingsende (mit Hinweis) – sonst würde die Dauer die Statistik verfälschen.

Danach werden die **Plangewichte fürs nächste Mal** aktualisiert (5.7). Die Abschlussansicht zeigt „Fürs nächste Mal“ – den Vorschlag je Übung, aber nur, wenn dieses Training das jüngste der Übung ist.

#### Nachträgliches Bearbeiten

Erledigte Sätze abgeschlossener Trainings lassen sich korrigieren, löschen oder nachtragen. **Datum, Beginn und Dauer** (höchstens 10 Stunden, nicht in der Zukunft) sind über die Datumszeile änderbar (`updateWorkoutTime`); die Zeitpunkte der Sätze wandern mit. Danach werden die **Rekorde der Übung vollständig neu aufgebaut** und die Plangewichte neu berechnet. Wird der letzte Satz gelöscht, verschwindet die Übung, ohne Übungen das Training. Nach dem Löschen eines Satzes, einer Planübung oder eines Körperdaten-Eintrags bietet der Hinweis 5 Sekunden lang **„Rückgängig“** (`toastUndo`).

---

### 5.2 Autoprogression (Doppelte Progression)

Die Progression steckt in `src/domain/progression.ts` (Funktion `suggestNext`) und ist eine **reine Funktion**: Sie bekommt die Sätze des letzten und vorletzten Trainings sowie die Vorgaben der Übung und liefert einen Vorschlag. Sie kennt weder Datenbank noch Oberfläche.

#### Das Prinzip

**Doppelte Progression** heißt: Man steigert in zwei Stufen.

1. **Erst Wiederholungen:** Mit gleichem Gewicht arbeitet man sich innerhalb des Wiederholungsbereichs (z. B. 8–12) nach oben.
2. **Dann Gewicht:** Schafft man in **allen** geplanten Sätzen das Maximum (z. B. 12), steigt das Gewicht – und die Wiederholungen beginnen wieder weiter unten.

#### Eingaben

| Parameter | Bedeutung |
|---|---|
| `last` | Arbeitssätze des letzten Trainings (Gewicht, Wdh., optional RIR) |
| `beforeLast` | Arbeitssätze des vorletzten Trainings (nur für „Gewicht runter“) |
| `sets` | geplante Arbeitssätze |
| `repMin`, `repMax` | Wiederholungsbereich |
| `targetRir` | Ziel-Reserve (Standard 1) |
| `weightStep` | Gewichtsschritt in kg |
| `startWeight` | Startgewicht, falls es noch keine Historie gibt |
| `repStep` | Schrittweite der Wdh. (Halteübungen: 5 Sekunden) |
| `loadOffset` | Körpergewicht bei Körpergewichtsübungen |
| `weightSteps` | echte Gewichtsstufen eines Geräts |
| `lastPlannedSets` | geplante Sätze des letzten Trainings, falls es an einem anderen Trainingstag war |

**Welche Trainings zählen** (`progressionBasis`): alle Trainings der Übung, **egal an welchem Trainingstag**, die zum heutigen Eintrag passen:

- **Gleiches Gerät.** Trainings ohne Geräteangabe gehören zum nächstjüngeren Training mit Gerät. An einem neuen Gerät beginnt die Übung mit einem geschätzten Gewicht; wechselt man zurück, ist das alte wieder da.
- **Überschneidender Wdh.-Bereich** (nur Gewichtsübungen). 6–8 und 8–12 teilen sich ein Gewicht, 5–6 und 12–15 nicht. Im neuen Bereich wird das erste Gewicht über das geschätzte 1RM umgerechnet und abgerundet.

Sätze von einem anderen Trainingstag werden am Wdh.-Bereich **dieses** Tages gemessen (Momentaufnahme `repMin`/`repMax`), Sätze vom selben Tag an der heutigen Vorgabe.

#### Schritt 1: Maßgebliches Gewicht bestimmen

„Geschafft ist geschafft“: Maßgeblich ist das **höchste Gewicht**, mit dem mindestens ein Satz des letzten Trainings das Wdh.-Minimum erreicht hat. Hat das kein Satz geschafft, gilt das häufigste Gewicht (bei Gleichstand das höhere). Bewertet werden nur die Sätze mit genau diesem Gewicht.

> Beispiel: 48 × 10 · 48 × 9 · 50 × 8 bei 8–12 → maßgeblich sind 50 kg.

#### Schritt 2: Entscheidungsbaum

```
Noch nie trainiert?
 └─ ja  → „first“: Startgewicht (am Gerät auf die nächste echte Stufe), Ziel = repMin in jedem Satz

Alle geplanten Sätze haben repMax erreicht
UND kein Satz wurde mit weniger Gewicht gemacht
UND es gibt ein höheres Gewicht?
UND (letztes Training an einem Tag mit anderem Bereich) reicht es damit auch heute für repMin?
 └─ ja  → GEWICHT HOCH (weight_up)

Alle Sätze mindestens repMin?
 └─ ja  → WIEDERHOLUNGEN HOCH (reps_up)

Hat KEIN Satz repMin erreicht
UND lag schon das vorletzte Training mit DIESEM Gewicht unter repMin
UND gibt es ein leichteres Gewicht?
 └─ ja  → GEWICHT RUNTER (weight_down)

sonst   → HALTEN (hold)
```

#### Steigerungsregel im Detail

Die Regel ist für alle Übungen gleich:

- **Jeder geplante Arbeitssatz** muss das Wdh.-Maximum erreicht haben.
- **Fehlende Sätze zählen als nicht geschafft.** Wer von 3 geplanten Sätzen nur 2 macht, steigert nicht – ein Gewicht wird erst „eingearbeitet“.
- **Ein abgespeckter Satz** (ein Satz mit weniger als dem maßgeblichen Gewicht) zählt als nicht geschafft. Ein Satz mit **mehr** Gewicht zählt mit, wenn auch er das Maximum erreicht.
- **Einzelvorgaben je Satz:** Jeder Satz wird an seinem eigenen Wdh.-Bereich gemessen; Sätze mit fest vorgegebenem Gewicht zählen nicht mit.
- Gesteigert werden kann nur, wenn es ein Gewicht zum Steigern gibt: Gewichtsschritt > 0, am Gerät eine höhere Stufe, und bei Körpergewichtsübungen ein Gewicht ≠ 0 (reines Körpergewicht hat nichts zum Steigern). Gewichtsübungen lassen sich auch von 0 kg aus steigern.
- Auf der höchsten Gerätestufe steigen stattdessen die Wiederholungen weiter, auch über das Maximum hinaus.

> Die frühere Einstellung „Mehrheit / erster Satz“ (`progressionTrigger`) wird aus Kompatibilitätsgründen noch gespeichert, aber nicht mehr ausgewertet.

#### Fall A: Gewicht hoch

**Neues Gewicht**

- Freie Gewichte: altes Gewicht + Gewichtsschritt.
- Gerät: die nächste echte Stufe.
- **RIR-Turbo:** Wurde in allen bewerteten Sätzen ein RIR eingetragen und lag er überall bei „3+“ (Ziel-RIR 0 oder 1) bzw. mindestens 3 über einem höheren Ziel-RIR, war es viel zu leicht → **doppelter Schritt** bzw. zwei Gerätestufen.

**Neue Ziel-Wiederholungen** – umgerechnet über das geschätzte 1RM (Epley-Formel):

```
e1RM          = Gewicht × (1 + Wdh. / 30)
Ziel-Wdh.     = abrunden( 30 × (e1RM_letzter_Satz / neues_Gewicht − 1) )
begrenzt auf  [repMin, repMax]
```

Das wird **für jeden Satz einzeln** aus dem gleichen Satz vom letzten Mal berechnet. Bei Körpergewichtsübungen wird mit der tatsächlich bewegten Last (Körpergewicht + Zusatz) gerechnet.

> **Beispiel:** Plan 3 × 8–12, Schritt 2,5 kg. Letztes Mal 60 kg × 12 · 12 · 12.
> e1RM = 60 × (1 + 12/30) = 84 kg → bei 62,5 kg: 30 × (84 / 62,5 − 1) = 10,3 → **62,5 kg × 10 · 10 · 10**.
>
> Mit RIR 3+ · 3+ · 3+ eingetragen → doppelter Schritt → **65 kg**, Ziel-Wdh. entsprechend 8 · 8 · 8 (30 × (84/65 − 1) = 8,8).

#### Fall B: Wiederholungen hoch

Alle Sätze liegen im Bereich, aber noch nicht alle am Maximum. Das Gewicht bleibt genau so, wie es bewegt wurde, das Ziel steigt **je Satz**:

```
Ziel = letzte Wdh. dieses Satzes + Bonus
Bonus = RIR des Satzes, mindestens 1, höchstens 3   (ohne RIR: +1)
Obergrenze = repMax   (ohne steigerbares Gewicht: keine Obergrenze)
nie weniger als die letzten Wdh. dieses Satzes: 12 · 8 · 6 bei 6–8 → 12 · 8 · 7
```

Wurde ein Satz mit einem **anderen** Gewicht gemacht, sagen seine Wdh. nichts über das Arbeitsgewicht aus: Dann gelten die Wdh. des nächstgelegenen Satzes mit Arbeitsgewicht, ohne Bonus (54 × 12 · 61 × 10 · 61 × 8 → 61 kg × 10 · 11 · 9).

> **Beispiel:** 60 kg × 12 · 11 · 10 (ohne RIR) → **12 · 12 · 11**.
> Mit RIR 2 · 2 · 1 bei 10 · 10 · 9 → **12 · 12 · 10**.
>
> **Reines Körpergewicht** (z. B. Klimmzüge ohne Gewicht): Es gibt nichts zum Steigern – die Wdh. wachsen über das Maximum hinaus weiter (12 → 13 → 14 …).
>
> **Halteübungen** (Plank): Schritt = 5 Sekunden pro Bonuspunkt.

#### Fall C: Halten

Mindestens ein Satz lag unter dem Minimum, aber die Bedingung für „runter“ ist nicht erfüllt. Gewicht bleibt, Ziel je Satz = max(repMin, letzte Wdh.).

> **Beispiel:** 60 kg × 9 · 7 · 6 bei 8–12 → **60 kg × 9 · 8 · 8**.

#### Fall D: Gewicht runter

Hat zuletzt **kein Satz** das Minimum erreicht und lag schon das Training davor mit diesem Gewicht darunter, ist das Gewicht zu hoch:

- Freie Gewichte: **rund 5 % weniger, mindestens ein Schritt**, immer in ganzen Schritten vom bisherigen Gewicht.
  Anzahl Schritte = max(1, aufrunden(5 % vom Gewicht / Schritt)).
  Gewichtsübungen gehen dabei **nie unter einen Gewichtsschritt** (also nie auf 0 kg); liegt das Gewicht schon dort, bleibt es beim Halten.
- Gerät: die höchste Stufe, die höchstens 95 % des Gewichts ist; gibt es keine, die nächste tiefere Stufe.
- Unterstützung (negatives Gewicht): mehr Unterstützung, also eine Stufe/einen Schritt weiter ins Negative.
- Ziel = repMin in jedem Satz.

> **Beispiel:** 60 kg, Schritt 2,5 kg: 5 % = 3 kg → 2 Schritte → **55 kg × 8 · 8 · 8**.

#### Vorschlag verwerfen

Verwirft man im Training einen Vorschlag (z. B. weil das nächste Gewicht nicht da ist), bleibt das Gewicht vom letzten Mal, und jeder Satz bekommt **eine Wdh. mehr** als zuletzt (bzw. 5 Sekunden bei Halteübungen). Annehmen stellt den ursprünglichen Vorschlag wieder her.

#### Begründung („Warum?“)

Jeder Vorschlag speichert eine `SuggestionReason` mit Gewicht, Wdh., Bereich, Schritt, Anzahl der Sätze am Maximum und Merkern (RIR-Turbo, kein Gewicht zum Steigern, Gerätestufen). `explainSuggestion` (`src/lib/explainSuggestion.ts`) macht daraus verständliche Absätze, z. B.:

> „Letztes Mal bei 60 kg: 12 · 12 · 12. Damit haben 3 von 3 Sätzen das Maximum von 12 Wiederholungen erreicht. Die Regel … ist erfüllt. Darum ist es Zeit für mehr Gewicht (+2,5 kg → 62,5 kg).“

#### Empfehlungen ausschalten

In den Einstellungen lässt sich die Progression abschalten. Dann schlägt die App einfach **dasselbe Gewicht und dieselben Wdh. wie zuletzt** vor – ohne Hinweise und ohne „Fürs nächste Mal“.

---

### 5.3 Geräte und Gewichtsstufen

Maschinen im Studio haben feste Gewichte: Steckgewichte mit ungleichen Abständen (5, 10, 15, 20, 25, 32, 39 …) oder Scheibengeräte. SzaneGym bildet das ab, damit Vorschläge immer **tatsächlich einstellbar** sind.

#### Gerätekatalog

- **Eingebauter Katalog** `src/db/seed/machines.json` (derzeit Version 3) mit Marke, Serie, Art, passenden Übungen und – bei „zertifizierten“ Geräten – geprüften, am Gerät abgelesenen Stufen, Zusatzstiften und Eigengewicht.
- **Online-Aktualisierung:** Die App kann den Katalog von GitHub Pages laden (`CATALOG_URL`). Veröffentlicht wird er nur beim Ausrollen einer Version, nicht bei jedem Push. Die neuere Fassung wird lokal zwischengespeichert; ohne Netz gilt die eingebaute.
- **Meine Geräte:** Aus dem Katalog übernommene oder eigene Geräte. Bereits übernommene Geräte werden **nicht automatisch** überschrieben, wenn sich der Katalog ändert – eigene Anpassungen bleiben erhalten.
- Ändert man die Stufen eines zertifizierten Geräts, entfällt das Zertifikat.

#### Stufen berechnen

| Funktion | Aufgabe |
|---|---|
| `generateStack(start, schritt, max)` | z. B. 10, 20 … 400 |
| `parseWeights(text)` | „5 10 15 20“, „40,50,60“ oder „42,5“ → Zahlen; erkennt, ob ein Komma Liste oder Dezimalzeichen ist |
| `effectiveWeights(stufen, zusatz)` | Platten plus jede Summe der Zusatzstifte: Stifte 2,5 + 2,5 ergeben je Platte +0 / +2,5 / +5 |
| `loadSteps(…, körpergewicht)` | bei Körpergewichtsübungen ist ein Stapel **Unterstützung**: mehr Platten = leichter, also negativ (−82 … −5) plus 0 = ohne Unterstützung |
| `stepUp` / `stepDown` | nächste Stufe darüber/darunter (oder `n` Stufen weiter) |
| `nearestStep` | nächstliegende Stufe (bei Gleichstand die leichtere) |
| `stackMove` | +/−-Tasten im Training springen zwischen echten Stufen; am Ende des Stapels bleibt das Gewicht stehen |

#### Auswirkungen

- Progression: Steigern = nächste Stufe; RIR-Turbo = zwei Stufen; Halten ändert das Gewicht nicht, auch wenn es keine Stufe ist; ein Startgewicht springt auf eine echte Stufe; Senken siehe 5.2 D.
- Ein Gerät ohne höhere Stufe → keine Gewichtssteigerung, sondern Wiederholungen.
- **Eigengewicht** (Schlitten, Stange) ist eine reine Info beim Gerät und wird **nirgends mitgerechnet**: Im Training sieht und ändert man nur Scheiben und Blöcke.
- **Sitzhöhe** und Notizen je Gerät werden im Training angezeigt. Ohne zugeordnetes Gerät gehört die Sitzhöhe zur Übung (Einstellung `seatHeights`, bei Maschine, Kabel und Multipresse); ein später zugeordnetes Gerät ohne eigene Sitzhöhe übernimmt sie.

---

### 5.4 Übungsarten: Gewicht, Körpergewicht, Halten

`loadKind` bestimmt die Art einer Übung:

| Art | Erkennung | Gewichtsfeld | Bewegte Last | Leistung gemessen an |
|---|---|---|---|---|
| **Gewicht** | Standard | aufgelegtes Gewicht (≥ 0) | eingetragenes Gewicht | geschätztes 1RM |
| **Körpergewicht** | Ausrüstung „Körpergewicht“ | Zusatz (+) oder Unterstützung (−), 0 = nur Körper | Körpergewicht + Feld | 1RM aus Gesamtlast; ohne erfasstes Körpergewicht: Wdh. |
| **Halten** | Übungstyp „Zeit“ | keines | 0 | Sekunden |

**Körpergewicht zum Zeitpunkt:** Für jedes Training gilt der letzte Körpergewichts-Eintrag davor, sonst der früheste danach. So rechnen alte Trainings mit dem damaligen Gewicht.

Halteübungen haben keine Rekorde und zählen nicht zum Volumen.

---

### 5.5 Startgewicht für neue Übungen

Kommt eine Gewichtsübung zum ersten Mal ins Training und hat kein Startgewicht, schätzt `estimateStartWeight` ein vorsichtiges Gewicht aus **schon trainierten Übungen mit demselben Hauptmuskel**:

1. Für jede Vergleichsübung: bestes geschätztes 1RM aus deren letztem Training.
2. **Normieren auf „Langhantel-Grundübung“** mit Lastfaktoren:
   Langhantel 1 · Multipresse 0,9 · Maschine 0,9 · SZ-Stange 0,8 · Kabel 0,7 · Kurzhantel 0,4 (je Hand); Isolationsübungen × 0,45.
3. **Umrechnen** auf Ausrüstung und Kategorie der neuen Übung.
4. **Median** aller Schätzungen.
5. Arbeitsgewicht für `repMax + Ziel-RIR` Wiederholungen (Epley rückwärts), dann **10 % Sicherheitsabschlag**.
6. Auf den Gewichtsschritt runden (am Gerät auf die nächste Stufe).

> **Beispiel:** Bankdrücken Langhantel zuletzt 80 kg × 8 → e1RM 101,3 kg. Neue Übung: Schrägbankdrücken Kurzhantel, 8–12, RIR 1.
> 101,3 × 0,4 = 40,5 → für 13 Wdh.: 40,5 / (1 + 13/30) = 28,3 → −10 % = 25,4 → Schritt 2 kg → **26 kg je Hand**.

Absicht: lieber etwas zu leicht – die Progression holt es in wenigen Trainings nach. Im Training ist so ein Gewicht als „geschätzt“ markiert.

---

### 5.6 Aufwärmsätze

Je Planübung lassen sich Aufwärmsätze einstellen; sie werden beim Start automatisch vor die Arbeitssätze gesetzt (`warmupTargets`):

- **Schema** (in % des Arbeitsgewichts):

  | Aufwärmsätze | Schema |
  |---|---|
  | 1 | 80 % × 5 |
  | 2 | 40 % × 8 · 80 % × 5 |
  | 3 | 40 % × 8 · 60 % × 5 · 80 % × 3 |
  | ab 4 | gleichmäßig von 40 % auf 80 %, Wdh. 8 · 6 · 4 · 3 · 2 |

- **Grundlage:** 40 % + 80 % ([Ribeiro 2020](https://pubmed.ncbi.nlm.nih.gov/32971729/)) und 80 % × 5 ([Viveiros 2024](https://pubmed.ncbi.nlm.nih.gov/39593476/)). Der Effekt ist klein: Vor 10er-Sätzen fand [Enes 2025](https://pubmed.ncbi.nlm.nih.gov/43116191/) kaum einen Unterschied zu gar keinem Aufwärmsatz. Ab 3 Sätzen ist das Schema abgeleitet, nicht getestet.
- **Bezug:** das Zielgewicht des ersten Arbeitssatzes.
  Die Prozente beziehen sich auf das **eingetragene Gewicht**, ohne Eigengewicht des Geräts.
- Gerundet auf den Gewichtsschritt, am Gerät auf eine echte Stufe, immer **unter** dem Arbeitsgewicht. Gibt es nichts Leichteres, gilt das Arbeitsgewicht.
- **Keine doppelten Gewichte**, solange es genug Stufen gibt. Bei groben Stufen kann ein Satz deshalb vom Schema abweichen.
- **Anzeige:** Im Training steht der tatsächliche Anteil nach dem Runden am Aufwärmsatz (z. B. 77 %).
- Körpergewicht: keine Zusatzlast, eine Unterstützung bleibt erhalten. Halteübungen: keine Aufwärmsätze.
- Offene Aufwärmsätze werden neu berechnet, wenn ein Aufwärmsatz dazukommt oder wegfällt und wenn ein Vorschlag angenommen/verworfen wird. Erledigte bleiben unverändert.
- Pause nach einem Aufwärmsatz: 60 Sekunden.

> **Beispiel:** 80 kg Arbeitsgewicht, 3 Aufwärmsätze, Schritt 2,5 → 32,5 kg × 8 · 47,5 kg × 5 · 65 kg × 3.

---

### 5.7 Mitwachsendes Plangewicht

Im Plan steht bei jeder Übung immer das **Gewicht fürs nächste Training** – es wächst mit (50 → 52,5 → … → 80 kg).

**Automatisch** (`syncPlanStartWeights`): Nach jedem Beenden, Bearbeiten oder Löschen eines Trainings und bei jedem App-Start wird für die betroffenen Planübungen der Vorschlag berechnet und als `startWeight` gespeichert. Ausgenommen sind Halteübungen und Übungen ohne Historie. Bei Körpergewicht ohne Zusatz steht 0.

**An allen Trainingstagen gleich** (`updatePlanExercise`): Gewicht, Gewichtsschritt und Gerät gehören zur Übung. Eine Änderung an einem Tag gilt sofort für alle Planübungen mit derselben Übung; das Gewicht nur bei gleichem Gerät und überschneidendem Wdh.-Bereich. Sätze, Wdh.-Bereich, Pause, Aufwärmsätze, Notiz und feste Satzgewichte bleiben je Tag. Altbestand gleicht `alignSharedValues` beim App-Start an: Es ergänzt fehlende Geräte und übernimmt das neueste Handgewicht.

**Von Hand** (`applyManualWeight`): Stellt man das Gewicht im Plan selbst ein, wird der Zeitpunkt (`startWeightSetAt`) gespeichert.

- Ist dieser Zeitpunkt **neuer als das letzte Training** der Übung, gilt das eigene Gewicht fürs nächste Training (Ziel: repMin in jedem Satz) und wird von der Automatik nicht überschrieben.
- Nach diesem Training rechnet die Progression **von dort aus weiter**, und das Gewicht wächst wieder automatisch mit.

---

### 5.8 Persönliche Rekorde

Zwei Rekordarten je Übung:

| Typ | Wert |
|---|---|
| `e1rm` | bestes geschätztes 1RM (Epley) aus bewegter Last und Wdh. |
| `max_weight` | höchste bewegte Last (bei Körpergewicht inklusive Körpergewicht) |

- Gezählt werden nur **erledigte Arbeitssätze** mit Wdh. und Last > 0; Halteübungen haben keine Rekorde.
- Gespeichert wird ein **Verlauf**: Jede Verbesserung ist eine neue Zeile mit Verweis auf den Satz.
- **Das erste Training einer Übung ist kein Rekord**, es wird aber als Basis gespeichert. Weder die Kennzahlen noch der Rekord-Pokal in der Trainingsansicht zählen diese Basis.
- Nach Korrekturen oder Löschen werden die Rekorde der Übung **chronologisch aus allen Trainings neu aufgebaut** (`rebuildRecords`) – so kann ein früheres Training wieder Rekordhalter werden.

---

### 5.9 Kennzahlen: Volumen, Leistung, Serie

Grundlage ist `workoutSummaries` (`src/db/stats.ts`), das alle abgeschlossenen Trainings in einem Durchgang auswertet.

| Kennzahl | Berechnung |
|---|---|
| **Dauer** | Ende − Start |
| **Volumen** | Summe bewegte Last × Wdh. (ohne Eigengewicht des Geräts) über alle erledigten Sätze außer Aufwärmsätzen; Halteübungen zählen nicht. Überall dieselbe Funktion (`setVolume`) |
| **Sätze / Übungen** | erledigte Sätze bzw. Übungen; zusätzlich „x/y“ gegenüber den geplanten Sätzen |
| **Rekorde** | Übungen mit mindestens einem echten Rekord (nicht die Basis) in diesem Training |
| **Leistung (Δ)** | je Übung: Ø Leistungswert der Sätze heute ÷ Ø der gleichen Sätze (1., 2., …) im vorherigen Training dieser Übung − 1; nur Sätze, die es beide Male gab; gemittelt über alle Übungen des Trainings. Leistungswert = e1RM, bei Körpergewicht ohne Körpergewichtsdaten Wdh., bei Halteübungen Sekunden. |
| **Zeitraum (30 Tage)** | Anzahl Einheiten, Summe Rekorde, Ø Leistungsveränderung |
| **Ø pro Woche** | Einheiten je Woche über die letzten 8 Wochen inklusive der laufenden |
| **Wochenserie** | Wochen in Folge mit mindestens einer Einheit; zählt ab dieser Woche oder – falls sie noch leer ist – ab letzter Woche |

Wochen beginnen am **Montag 00:00 lokaler Zeit**; Wochengrenzen werden kalendarisch berechnet, damit Zeitumstellungen (167/169-Stunden-Wochen) nichts verschieben.

---

### 5.10 Muskel-Map und Muskel-Empfehlungen

#### Wochenvolumen je Muskel

- Gezählt werden **erledigte Arbeitssätze** abgeschlossener Trainings.
- **Hauptmuskel zählt voll, jeder Hilfsmuskel halb.**
- Zeitraum: letzte 7 Tage oder **Durchschnitt der letzten 4 Wochen** (28 Tage ÷ 4).

#### Einfärbung

| Status | Sätze pro Woche |
|---|---|
| keine | 0 |
| zu wenig | unter 3 |
| knapp | 3 bis unter 6 |
| **im Ziel** | **6–12** |
| zu viel | über 12 |

Der Zielkorridor von 6–12 harten Sätzen pro Muskel und Woche ist ein gängiger Richtwert für Muskelaufbau. Tippt man einen Muskel an, zeigt die App, aus welchen Übungen und Trainings die Sätze stammen.

#### Planabdeckung

Auch ein Plan wird so bewertet (geplante Sätze, jeder Trainingstag einmal pro Woche) – für den ganzen Plan oder je Tag.

#### Empfehlungen (`recommendMuscles`)

Für den aktiven Plan, sortiert nach Dringlichkeit:

| Fall | Bedingung | Empfehlung |
|---|---|---|
| **Ergänzen** | geplant < 6 Sätze | fehlende Sätze nennen, bis zu 3 passende Übungen vorschlagen (noch nicht im Plan, empfohlene und Grundübungen zuerst), am leichtesten Trainingstag ergänzen |
| **Reduzieren** | geplant > 12 Sätze | Hinweis: darüber kaum Mehrwert, kostet Erholung |
| **Regelmäßigkeit** | Plan im Ziel, aber real < 6 und < 75 % des Geplanten | Einheiten fielen vermutlich aus |

#### Progressions-Tipps (`recommendProgression`)

Je Übung nach den eigenen Planvorgaben: Ziel erreicht → „Mehr Gewicht“ (um den Gewichtsschritt), sonst „Mehr Wiederholungen“. Überfällige Gewichtssteigerungen stehen zuerst, danach nach Nähe zum Wdh.-Ziel.

---

### 5.11 Nächster Trainingstag

`nextPlanDay`: der Tag **nach dem zuletzt trainierten Tag** des aktiven Plans, in Plan-Reihenfolge und im Kreis (nach dem letzten Tag kommt wieder der erste); ohne Training der erste Tag. Auf der Startseite lässt sich jeder andere Tag per Chip wählen.

Neben jedem Tag steht, wann er zuletzt gemacht wurde, farbig: 0–2 Tage grün, 3 Tage gelb, ab 4 Tagen rot, noch nie grau.

---

### 5.12 Pausentimer und Bildschirm-Sperre

- **Pausentimer** (optional): startet nach jedem abgehakten Satz mit der Pause der Übung (Aufwärmsatz: 60 s). ±15 Sekunden, Stopp.
  Gespeichert wird nur der **Endzeitpunkt** (im Zustand und in `localStorage`) – der Timer überlebt so Neuladen und App-Wechsel und läuft immer genau.
  Standardpausen: Grundübungen 150 s, Isolationsübungen 90 s (einstellbar).
- **Geschätztes Trainingsende** (`src/domain/workoutEta.ts`): ab dem letzten abgehakten Satz gerechnet. Das eigene Tempo ergibt sich aus den Abständen der Sätze und fließt nach und nach ein; lange Unterbrechungen zählen nur begrenzt.
- **Wake Lock:** Während des Trainings bleibt der Bildschirm an (Screen Wake Lock API). Nach Rückkehr in die App wird die Sperre erneut angefordert.

---

## 6. Funktionen nach Bereichen

### 6.1 Training (Startseite)

- Datum, Begrüßung, Profilbild.
- **Diese Woche** mit Kürzeln der trainierten Tage; aufklappbar zur **Monatsansicht**.
- Kennzahlen der letzten 30 Tage: Einheiten, Leistung, Rekorde (antippbar → Verlauf).
- **Als Nächstes:** nächster Trainingstag mit Symbol, Übungsliste, Sätzen × Wdh., Gewicht, „neu“-Markierung, geschätzter Dauer und „zuletzt gemacht“.
- Training starten bzw. **fortsetzen**, wenn eines läuft.
- **Backup-Hinweis** (Warndreieck oben), wenn die letzte Sicherung länger als 7 Tage her ist.
- **Backup-Erinnerung** als Fenster nach 14 Tagen, siehe 7.6.

### 6.2 Gym-Modus (laufendes Training)

- Aufbau im Code: `WorkoutPage` (Ablauf) mit `ExerciseCard`, `SetRow`, `ActiveSetRow`, `SuggestionBar`, `ExerciseMenu`, `CollapsedRow`, `TimePanel`, `RestBar`, `FinishSheet`; Auswertungen in `workoutRow.ts`.
- Trefferflächen mindestens 44 × 44 px (`tap-44` in `src/index.css` vergrößert sie unsichtbar).
- Vollbild, Uhrzeit und Trainingsdauer, Bildschirm bleibt an.
- Übungen als Strang mit Status-Knoten: offen, fertig (grün), mit übersprungenen Sätzen (orange).
- Übungsnamen werden nur für die Anzeige in Titel und Ausführung geteilt (`src/lib/exerciseName.ts`): „Schulterdrücken (Maschine)“ → „Schulterdrücken“, darunter „Maschine“. Gespeichert, geteilt und exportiert wird der volle Name.
- Verlauf, „Zuletzt an …“ und zugeklappte Übung zeigen klein die Gesamtsumme der Arbeitssätze (Gewicht × Wdh.).
- Kopf jeder Übung: Name, rechts der Trend, darunter Ausführung, Wdh.-Bereich („8–10x“) und Sitzhöhe (antippbar; auch über ⋮ eintragbar).
- Je Übung: Vorschlagsleiste mit „Warum?“, Annehmen/Verwerfen, Gerätinfo (Stufen, Sitzhöhe), letzte Trainings (alle Tage, darüber das letzte Mal an diesem Trainingstag), Notiz vom letzten Mal, Trend.
- Satzeingabe per Tastatur, +/−-Tasten oder beidem; bei Geräten springen +/− zwischen echten Stufen; bei Körpergewicht wechselt Antippen das Vorzeichen (Zusatz ↔ Unterstützung).
- Optional RIR je Satz.
- Sätze/Aufwärmsätze hinzufügen, Übungen hinzufügen, tauschen, überspringen, entfernen, umsortieren.
- Supersätze (Gruppen) aus dem Plan.
- Abschluss: Bewertung 1–5 Sterne mit Begründung, Notiz, Zusammenfassung, „Fürs nächste Mal“.

### 6.3 Historie und Trainingsdetails

- Alle abgeschlossenen Trainings mit Datum, Dauer, Volumen, Sätzen (x/y), Rekorden und Leistung; der aktuelle Monat ist aufgeklappt.
- Detailansicht: alle Übungen und Sätze, Bewertung, Notiz; Sätze korrigieren, löschen, nachtragen; Datum und Dauer ändern; Training löschen; **als PDF teilen**.

### 6.4 Pläne

- Mehrere Pläne, einer ist **aktiv**. Anlegen, umbenennen, duplizieren, löschen (Trainings bleiben erhalten). Der erste Plan wird automatisch aktiv; wird der aktive Plan gelöscht, übernimmt der zuletzt geänderte.
- **Vorlagen:** „OK / UK“ (Standard), „OK / UK – Fokus Brust & Schulter (V-Form)“, „Oberkörper / Unterkörper“, „Ganzkörper A / B“, „Push / Pull / Beine“.
- **Trainingstage:** anlegen, umbenennen, sortieren, in andere Pläne kopieren, löschen; eigenes **Kürzel**, **Kürzel-Farbe** und **Symbol**.
- **Tages-Symbole:** Katalog mit Körper-Symbolen im Linienstil (Bizeps, Brust, Rücken, Schultern, Bauch, Beine, Bein, Po, Waden, Oberkörper, Ganzkörper) und Symbolen für Stil und Ziel (Kraft, Pump, Ausdauer, Erholung …). Schlüssel sind dauerhaft; unbekannte Schlüssel aus neueren Versionen werden ignoriert.
- **Übungen je Tag:** Sätze, Wdh.-Bereich, Ziel-RIR, Pause, Gewicht (wächst mit), Gewichtsschritt, Gerät (diese drei gelten für alle Tage mit der Übung), Aufwärmsätze, **Sätze einzeln einstellen** (eigener Wdh.-Bereich/festes Gewicht je Satz), Notiz, Supersatz-Gruppe; Übung im Plan tauschen (behält Platz und Vorgaben, setzt gerätebezogene Werte zurück).
- **Muskelabdeckung** des Plans bzw. Tages (siehe 5.10).
- **Teilen** (siehe 7).

### 6.5 Übungen

- Katalog mit 69 eingebauten Übungen, gruppiert nach Muskel, mit Ausführungshinweis, Haupt-/Hilfsmuskeln, Ausrüstung und Kategorie.
- **⭐ Empfohlen:** Übungen mit guter Studienlage bzw. Belastung in gedehnter Position; eigene Sterne überschreiben die Empfehlung.
- Suche über Name, Muskel und Ausrüstung (jedes Suchwort muss vorkommen), Filter nach Muskel und „nur empfohlene“; je Übung das zuletzt benutzte Gewicht.
- **Eigene Übungen** anlegen, bearbeiten, löschen. Gelöscht wird die Übung auch aus allen Plänen; gibt es schon Trainings damit, wird sie ausgeblendet statt gelöscht, damit der Verlauf ihren Namen behält.
- Detailansicht mit Leistungsverlauf, letzten Trainings und Verwendung (Planübungen, Trainings).

### 6.6 Muskeln

Muskel-Map (Vorder- und Rückseite) mit Zeitraum 7 Tage / Ø 4 Wochen, Legende, „Braucht Aufmerksamkeit“ / „Gut abgedeckt“, Herkunft der Sätze je Muskel, Empfehlungen für den Plan und Progressions-Tipps.

### 6.7 Fortschritt

| Ansicht | Inhalt |
|---|---|
| Übersicht | Verlauf der Einheiten, Leistung, Rekorde; Filter nach Plan |
| Übungen | Leistungskurve je Übung (bester Wert pro Training), Veränderung erstes → letztes Training |
| Kennzahlen | Gesamtwerte: Einheiten, Volumen, Zeit, Ø Dauer, Sätze, Rekorde, Ø pro Woche, Wochenserie, Wochen-Diagramm |
| Körper | Körpergewicht, Körperfett, Bauchumfang, Muskelmasse; Verlauf, BMI, Veränderung |

### 6.8 Geräte

Katalog durchsuchen, Geräte übernehmen oder eigene anlegen, Stufen erfassen (Liste, Start/Schritt/Max), Zusatzstifte, Eigengewicht, Sitzhöhe, Notizen; Katalog online aktualisieren; Planübungen zuordnen; **Stufen teilen** (siehe 7).

### 6.9 Einstellungen

| Bereich | Einstellungen |
|---|---|
| Profil | Name, Profilbild (verkleinert gespeichert), Körpergröße (für BMI), Körperdaten |
| Training | Einheit kg/lbs, Pausen für Grund- und Isolationsübungen, Pausentimer an/aus, RIR-Eingabe an/aus, Eingabeart (Tastatur/Tasten/beides), Empfehlungen an/aus, Ausdauer-Tab an/aus |
| Daten & Backup | Backup erstellen, Backup einspielen, automatische Sicherung (Android), Trainings als CSV, Bericht als PDF, Status „dauerhafter Speicher“ |
| Hilfe | Rundgang durch die App erneut starten (siehe 6.11) |
| Info | Version mit „Was ist neu?“, Plattform |

### 6.10 Ausdauer (optional)

Einheiten mit Art (Laufen, Radfahren, Gehen/Wandern, Rudern, Schwimmen, Sonstiges), Dauer, Intensität (locker = Zone 2, zügig, hart = Intervalle), Puls, Anstrengung 1–10, Distanz und Notiz. **Wochenziel nach WHO: 150 Minuten mäßige Intensität; harte Minuten zählen doppelt.** Fortschrittsbalken und Wochenverlauf.

---

### 6.11 Rundgang für neue Nutzer

Beim ersten Start führt ein Rundgang in 10 Schritten durch die App (`src/features/onboarding/`). Jeder Schritt öffnet die passende Seite im Hintergrund, unten erklärt eine Karte in wenigen Punkten, was man dort findet:

| # | Seite | Inhalt |
|---|---|---|
| 1 | Training | Willkommen: was die App kann, offline, ohne Konto |
| 2 | Training | nächster Trainingstag, Tagesauswahl, Wochenleiste |
| 3 | Training | Gym-Modus: Sätze eintragen, Übungsmenü (tauschen, überspringen, Sätze, Notiz) |
| 4 | Training | automatische Steigerung in Kurzform (siehe 5.2) |
| 5 | Pläne | Vorlagen, Anpassen, Teilen per Code, Geräte |
| 6 | Historie | Trainings öffnen, korrigieren, nachtragen |
| 7 | Muskeln | Sätze pro Muskel und Woche, Ziel 6–12, Empfehlungen |
| 8 | Fortschritt | Kalender, Kurven, Rekorde, Körpergewicht |
| 9 | Einstellungen | Einstellungen, Backup, Rundgang wiederholen |
| 10 | Training | Los geht’s |

- **Überspringen** geht in jedem Schritt (auch mit der Android-Zurück-Taste). Ein Tippen neben die Karte beendet ihn nicht versehentlich.
- Fertig oder übersprungen: `tutorialDone = true`, der Rundgang kommt nicht wieder von selbst.
- **Nur neue Nutzer:** Beim Update gilt der Rundgang für jeden, der schon Trainings hat, als gesehen (Startablauf 3.3).
- In den Einstellungen unter **Hilfe → Rundgang durch die App** jederzeit wiederholbar.
- Während eines laufenden Trainings (Gym-Modus) startet er nicht.

### 6.12 Neu in dieser Version

Nach einem Update erscheint einmal ein Fenster mit den wichtigsten Neuerungen (`src/app/whatsNew.ts`). Neue Nutzer sehen es nicht. Bei jeder Version mit sichtbaren Änderungen einen Eintrag ergänzen; ein Test verlangt dazu einen Abschnitt in `CHANGELOG.md`. Die zuletzt gesehene Version liegt in `localStorage`, nicht in der Datenbank.

## 7. Teilen, Import, Export und Datensicherung

### 7.1 Plan teilen

Format `szanegym.plan`, Version 1 (`src/domain/shareFormat.ts`):

- Enthält Plan, Tage (Name, Kürzel, Farbe, Symbol), Übungsvorgaben und **alle benutzten Übungen** – der Empfänger kann so auch eigene Übungen des Absenders anlegen.
- Wahlweise **mit oder ohne Gewichte**.
- Übungen werden über ihren stabilen **`key`** zugeordnet, nicht über IDs.

| Weg | Beschreibung |
|---|---|
| **Datei** `.szanegym` | JSON-Datei über das Teilen-Menü |
| **Code** | `SZANEGYM:` + gzip-komprimiertes JSON in Base64url – passt in eine WhatsApp-Nachricht; wird auch erkannt, wenn er in längerem Text steckt, Umbrüche enthält oder danach noch Text folgt (die App probiert die längste gültige Fassung) |
| **Lesbarer Text** | Plan als Klartext |
| **PDF** | Plan als Dokument (wird vorab erzeugt, damit das Teilen auf dem iPhone direkt im Tipp startet) |

**Import** (`importPlan`, in einer Transaktion):

1. Validierung mit zod (Grenzen, bekannte Muskeln/Ausrüstung, jede Übung im Plan ist mitgeliefert, Formatversion nicht neuer als die App).
2. Übungen über `key` zuordnen, fehlende als eigene Übungen anlegen.
3. **Neuer Plan:** übernimmt die Plan-ID des Absenders → später „Aktualisieren“ möglich. Ist der Name schon vergeben, wird „(von Autor)“ angehängt.
4. **Aktualisieren** (gleiche Plan-ID vorhanden): Tage und Planübungen werden **weiterverwendet** – gleiche Übung am gleichen Tag behält ID und Gerätezuordnung. So bleiben Tagesrotation, „zuletzt gemacht“ und Verlaufs-Verknüpfungen erhalten.
5. **Als Kopie:** weiterer Plan mit neuer ID.

Auf Android öffnet die App eingehende Dateien und geteilte Texte direkt (eigenes natives Plugin `IncomingSharePlugin`, Intent-Filter für VIEW/SEND).

### 7.2 Plan aus Text importieren

`src/domain/markdownImport.ts` liest Pläne aus freiem Text, z. B. aus einem Chat mit einer KI:

- Überschriften (`#`, `##`, **fett**, „Tag A:“) werden zu Plan und Trainingstagen.
- Übungen aus Markdown-Tabellen oder Listen: „Bankdrücken – 3 × 8–12 · Pause 2:30 · 60 kg“.
- Pausen in vielen Schreibweisen („2:30“, „90 s“, „2–3 min“ → der kleinere Wert).
- **Übungs-Zuordnung** über normalisierte Namens-Wörter (ohne Umlaute/Satzzeichen, Gerätebegriffe vereinheitlicht) mit Status *genau / wahrscheinlich / unbekannt*; für Unbekanntes schätzt die App Muskel und Ausrüstung und lässt den Nutzer entscheiden.
- Ergebnis wird ins normale Plan-Format umgewandelt und wie ein geteilter Plan importiert.

### 7.3 Geräte-Stufen teilen

Format `szanegym.machines`, Datei `.szanegym-geraete`: Name, Marke, Art, Übungen, Stufen, Zusatzstifte, Eigengewicht – **keine Trainingsdaten, keine Sitzhöhe**. Beim Import wird **nichts überschrieben**: Unbekannte Geräte werden angelegt, bekannte (gleicher Katalog-Schlüssel oder Name) bekommen nur Stufen, wenn sie noch keine haben.

### 7.4 Export

- **CSV:** eine Zeile pro Satz, Semikolon und Dezimalkomma (öffnet direkt in deutschem Excel/Numbers), mit BOM für Umlaute, Gewichte in kg.
- **PDF:** Trainingsbericht, einzelnes Training oder Plan – erzeugt vom eigenen PDF-Schreiber (Helvetica, WinAnsi-Zeichensatz), ohne Bibliothek und offline.

### 7.5 Backup

Format `szanegym.backup`, Datei `.szanegym-backup` (`src/domain/backup.ts`):

- Enthält **alle Nutzerdaten**: eigene Übungen, Pläne, Tage, Planübungen, Trainings, Sätze, Rekorde, Einstellungen, Körperdaten, Geräte, Ausdauer. Eingebaute Übungen werden nicht gesichert – sie kommen aus der App.
- **Einspielen ersetzt alle Daten** in einer einzigen Transaktion – schlägt etwas fehl, bleibt alles wie vorher. Das Einspielen der eingebauten Übungen gehört zur selben Transaktion.
- **Prüfung vor dem Einspielen:** Pflichtfelder jeder Zeile (Verweise, Zeitpunkte, Zahlen); bei einem Fehler nennt die Meldung die Stelle. Unbekannte Felder bleiben erhalten.
- **Größengrenzen:** Backup 50 MB, Gerätedatei 1 MB, Plandatei 2 MB; ein Plan-Code darf entpackt höchstens 2 MB groß sein.
- Auf Android wird **vor dem Einspielen automatisch der aktuelle Stand gesichert**, damit ein Versehen rückgängig zu machen ist.

**Automatische Sicherung (nur Android):** alle 7 Tage (sobald es Trainings gibt) still eine Datei in **Dokumente/SzaneGym**. Dort überlebt sie auch eine Deinstallation. Die letzten 4 automatischen Sicherungen bleiben, ältere werden gelöscht; Sicherungen vor dem Einspielen bleiben unberührt. Fehler werden gespeichert und in den Einstellungen angezeigt.

**iPhone:** Eine Web-App kann keine Dateien unbemerkt ablegen. Deshalb zeigt die Startseite nach 7 Tagen einen Hinweis und nach 14 Tagen ein Erinnerungsfenster (7.6). Das Teilen wird so vorbereitet, dass es direkt im Tipp ausgelöst wird (Safari verlangt eine frische Nutzergeste); lehnt der Browser trotzdem ab, wartet die fertige Datei in einem Fenster mit „Teilen“ und „Herunterladen“.

---

### 7.6 Backup-Erinnerung

Weil die Daten nur auf dem Gerät liegen, erinnert die App aktiv ans Sichern (`src/domain/backupReminder.ts`, `BackupReminder.tsx`):

- **Wann:** Die letzte Sicherung ist **14 Tage oder länger** her. Als Sicherung zählt ein von Hand erstelltes Backup und auf Android die automatische Sicherung, solange sie fehlerfrei läuft. Wurde noch nie gesichert, zählen die 14 Tage ab dem ersten abgeschlossenen Training – wer gerade erst anfängt, wird nicht sofort gedrängt. Ohne Trainings gibt es keine Erinnerung.
- **Wo:** als Fenster beim Öffnen der Startseite, nicht im Gym-Modus und nicht während des Rundgangs. Geprüft wird einmal pro App-Start.
- **„Jetzt sichern“** erstellt das Backup direkt aus dem Tippen heraus (wichtig für das Teilen auf dem iPhone) und öffnet das Teilen-Menü. Bricht man ab, erinnert der nächste Start wieder.
- **„Später“** (oder Schließen) verschiebt die Erinnerung um **3 Tage** (`backupReminderSnoozedUntil`).
- Auf Android erscheint das Fenster in der Praxis nur, wenn die automatische Sicherung nicht klappt.
- Zusätzlich bleibt das stille Warndreieck auf der Startseite ab 7 Tagen.

## 8. Plattformen, Build und Auslieferung

### 8.1 Plattform-Weiche

`src/platform/index.ts` unterscheidet `android` (Capacitor), `ios-web` und `web`.

| Funktion | Android-App | iPhone-Web-App |
|---|---|---|
| Teilen | natives Teilen-Menü mit echter Datei | Web Share API, sonst Zwischenablage bzw. Download |
| Dateien | Capacitor Filesystem (Dokumente-Ordner) | nicht möglich |
| Automatische Sicherung | ja | Erinnerung |
| Eingehende Pläne | „Öffnen mit“ / „Teilen“ | Code einfügen oder Datei wählen |
| Zurück-Taste | Overlays schließen, dann navigieren | Browser-Verhalten |
| Updates | neue APK | Service Worker lädt im Hintergrund, Hinweis „Neue Version – Neu laden“ |
| Service Worker | nicht registriert (Dateien liegen in der App) | registriert, Offline-Cache |

### 8.2 Android-App

- App-ID `de.szanegym.app`, Hintergrundfarbe `#0b0d10`.
- Name und Code der Version kommen aus `package.json` (0.40.0 → Code 40000).
- Einzige Berechtigung: Internet (für den Gerätekatalog).
- Build:

```powershell
npm run android:sync
cd android
.\gradlew assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

`android:sync` führt Typprüfung, Produktions-Build und `cap sync` aus und kopiert die Web-Dateien ins Android-Projekt.

### 8.3 iPhone-Lösung: Web-App (PWA) im Detail

#### Warum eine Web-App statt einer App-Store-App?

Eine native iPhone-App bräuchte einen Mac, ein kostenpflichtiges Apple-Entwicklerkonto (99 €/Jahr) und den Weg über den App Store oder TestFlight. Eine **Progressive Web App (PWA)** braucht nichts davon: Safari kann jede Webseite als App auf den Home-Bildschirm legen. Mit Manifest, Service Worker und lokaler Datenbank verhält sie sich dann wie eine installierte App – Vollbild, eigenes Icon, offline lauffähig. Kosten: 0 €.

Der Code ist **derselbe wie in der Android-App**. Unterschiede gibt es nur beim Basis-Pfad, beim Service Worker und in der Plattform-Schicht (`src/platform/`).

#### Bausteine

```
┌─────────────────────────────── iPhone ───────────────────────────────┐
│  Home-Bildschirm-Icon (apple-touch-icon)                             │
│        │ Start im Vollbild (eigener Web-App-Kontext, nicht Safari)   │
│        ▼                                                              │
│  Service Worker (sw.js, Workbox) ──► Cache: alle App-Dateien          │
│        │  liefert index.html, JS, CSS, Schrift, Icons – auch offline  │
│        ▼                                                              │
│  React-App  ──►  Dexie  ──►  IndexedDB (Trainingsdaten, lokal)        │
└───────────────────────────────────────────────────────────────────────┘
         ▲ nur bei Internet: neue Version / Gerätekatalog
         │
   GitHub Pages: https://<benutzer>.github.io/SzaneGym/
         ▲
   GitHub Actions (bei Versions-Tag v*): Lint → Tests → Build → Veröffentlichen
```

| Baustein | Datei / Ort | Aufgabe |
|---|---|---|
| **Basis-Pfad** | `VITE_BASE=/SzaneGym/` beim Build | GitHub Pages liefert die App unter `/SzaneGym/` aus. Vite schreibt alle Pfade in `index.html` und im Code auf diesen Pfad um; React Router übernimmt ihn als `basename`. Die Android-App nutzt `/`. |
| **Web-App-Manifest** | `manifest.webmanifest` (von vite-plugin-pwa erzeugt) | Name, `start_url`/`scope` = `/SzaneGym/`, `display: standalone` (ohne Browser-Leisten), Hochformat, Farben, Icons |
| **iOS-Meta-Tags** | `index.html` | `apple-mobile-web-app-capable` (Vollbild), `apple-mobile-web-app-status-bar-style: black-translucent` (App läuft unter die Statusleiste), `apple-mobile-web-app-title`, `viewport-fit=cover` |
| **Home-Bildschirm-Icon** | `apple-touch-icon-180x180.png` | iOS nimmt für den Home-Bildschirm dieses Icon (nicht die Manifest-Icons); randlos, iOS rundet die Ecken selbst ab |
| **Sichere Ränder** | CSS-Klassen `pt-safe` / `pb-safe` mit `env(safe-area-inset-*)` | Inhalt rutscht nicht unter Notch/Dynamic Island und Home-Leiste |
| **Service Worker** | `sw.js` + Workbox (Modus `generateSW`) | speichert beim ersten Besuch **alle App-Dateien** (derzeit 23 Dateien, ca. 1,1 MB) mit Prüfsummen vor und liefert sie danach aus dem Cache |
| **Navigations-Fallback** | Workbox `NavigationRoute` → `/SzaneGym/index.html` | jeder Pfad (z. B. `/SzaneGym/plans/…`) öffnet offline die App, der Router zeigt dann die richtige Seite |
| **SPA-Fallback online** | `404.html` = Kopie von `index.html` | GitHub Pages kennt keine Umleitungen; unbekannte Pfade bekommen so trotzdem die App |
| **Update-Hinweis** | `src/app/UpdatePrompt.tsx` | registriert den Service Worker – **nur im Browser**, nie in der Android-App – und zeigt „Neue Version verfügbar – Neu laden“ |
| **Datenbank** | IndexedDB über Dexie | alle Trainingsdaten, genau wie auf Android |

#### Lebenszyklus

**1. Erstinstallation**
1. Link in Safari öffnen. Die App startet, der Service Worker installiert sich und lädt alle Dateien in den Cache.
2. Teilen → „Zum Home-Bildschirm“. iOS legt das Icon an und merkt sich Name und Start-Pfad.
3. Ab jetzt startet die App vom Icon im Vollbild – als **eigener Web-App-Kontext**, getrennt von Safari.

**2. Normaler Start (auch offline)**
- Der Service Worker beantwortet alle Anfragen aus dem Cache. Netz ist nicht nötig.
- `requestPersistentStorage()` bittet darum, den Speicher als dauerhaft zu behandeln. Der Status steht in den Einstellungen unter „Dauerhafter Speicher“.

**3. Update**
1. Beim Ausrollen (Versions-Tag) veröffentlicht GitHub Actions einen neuen Build mit neuem `sw.js` (neue Prüfsummen).
2. Startet der Nutzer die App mit Internet oder kehrt in sie zurück (höchstens alle 15 Minuten), vergleicht der Browser `sw.js`. Ist es neu, lädt der neue Service Worker im Hintergrund alle geänderten Dateien und **wartet** (`registerType: 'prompt'`).
3. Die App zeigt „Neue Version verfügbar“. „Neu laden“ aktiviert den neuen Service Worker und lädt die Seite neu; „Später“ lässt die alte Version weiterlaufen.
4. Beim ersten Start der neuen Version laufen `ensureSeed` (neue eingebaute Übungen) und `syncPlanStartWeights` auf den **vorhandenen** Daten. Darum müssen alle Datenänderungen abwärtskompatibel und nicht-destruktiv sein (siehe 10.).

#### Datenhaltung auf dem iPhone

- Die Daten liegen in der **IndexedDB des Home-Bildschirm-Kontexts**. Safari-Tabs mit derselben Adresse haben einen **getrennten** Speicher: Daten, die man im Safari-Tab eingibt, sind in der Home-Bildschirm-App nicht zu sehen und umgekehrt.
- **Wird das Icon vom Home-Bildschirm gelöscht, löscht iOS die Daten.** Das ist der wichtigste Grund für regelmäßige Backups.
- Safaris automatische Löschung von Webseiten-Daten nach längerer Nichtnutzung gilt für Home-Bildschirm-Apps nach Apples Angaben nicht; der dauerhafte Speicher wird zusätzlich angefragt.
- Kein Server: Ein Gerätewechsel geht nur über eine Backup-Datei.

#### Einschränkungen von iOS und wie die App damit umgeht

| Einschränkung | Lösung in SzaneGym |
|---|---|
| Keine Dateien im Hintergrund schreiben | keine automatische Sicherung; stattdessen Hinweis nach 7 Tagen und **Erinnerungsfenster nach 14 Tagen** (7.6); Backup über das Teilen-Menü (z. B. „In Dateien sichern“) |
| `navigator.share()` nur direkt nach einem Tippen erlaubt | Inhalte (Plan-Datei, Code, Text, PDF) werden **vorab** berechnet, damit das Teilen sofort im Tipp startet. Lehnt Safari trotzdem ab (z. B. weil das Backup erst zusammengebaut werden musste), wartet die fertige Datei in einem Fenster mit „Teilen“ und „Herunterladen“ (`ShareRetryHost`) – ein neues Tippen ist eine frische Geste. |
| Keine Registrierung als „Öffnen mit …“-Ziel | Import per **Code einfügen** (Zwischenablage) oder **Datei wählen** (Dateien-App, z. B. aus WhatsApp „In Dateien sichern“) |
| Zwischenablage lesen fragt jedes Mal nach | „Einfügen“ ist eine bewusste Aktion; Text kann auch von Hand eingefügt werden |
| Keine Hintergrund-Ausführung | der Pausentimer speichert nur den **Endzeitpunkt** und stimmt nach Rückkehr in die App sofort wieder; einen Ton im Hintergrund gibt es nicht |
| Bildschirm geht aus | Screen Wake Lock API, wo iOS sie unterstützt; nach Rückkehr in die App wird sie neu angefordert, sonst passiert nichts |
| Home-Bildschirm-Icon wird nicht aktualisiert | iOS übernimmt das Icon nur beim Hinzufügen. Ein neues Icon käme nur durch Löschen und neu Hinzufügen – das löscht aber die Daten (siehe oben) und wird deshalb nicht empfohlen. |
| Erkennung iPhone/iPad | `platformKind()` prüft den User-Agent; iPads mit Desktop-Kennung werden über Touch-Punkte erkannt |

#### Lokal testen

```powershell
$env:VITE_BASE='/SzaneGym/'; npm run build; npm run preview
```

In Git Bash zusätzlich `MSYS_NO_PATHCONV=1` setzen, sonst wird `/SzaneGym/` in einen Windows-Pfad umgeschrieben. Der Service Worker läuft nur im Produktions-Build, nicht im Entwicklungsserver.

### 8.4 Auslieferung (Release-Prozess)

```
Code ändern → npm run check → Version in package.json erhöhen
      → Commit + Push auf main             (verändert die iPhone-App NICHT)
      → Tag v<Version> pushen               (= ausrollen)
            → GitHub Actions: npm ci · Lint · Tests · Build mit Basis-Pfad /<repo>/
            → 404.html = index.html (SPA-Fallback für GitHub Pages)
            → machines.json für die Online-Katalog-Aktualisierung kopieren
            → Veröffentlichung auf GitHub Pages
```

Das iPhone bekommt Änderungen also **nur über einen Versions-Tag** – normale Pushes sind sicher. Schlägt ein Test fehl, wird nichts veröffentlicht. Die Version wird beim Build als `__APP_VERSION__` eingebettet und in den Einstellungen angezeigt.

### 8.5 Content-Security-Policy

Der fertige Build enthält eine strenge CSP (`scripts/csp.ts`): nur eigene Dateien, keine Inline-Skripte, einzige fremde Adresse ist der Online-Gerätekatalog. zod läuft deshalb ohne `new Function` (`src/lib/zodConfig.ts`). Im Entwicklungsserver ist sie nicht aktiv. Android: Capacitor braucht dafür eine WebView mit `DOCUMENT_START_SCRIPT`; sehr alte WebViews würden die Brücke als Inline-Skript laden, das die CSP blockt.

### 8.6 App-Icon

Das Icon (grüner Pump-Arm mit leichtem Leuchten auf dunklem Grund) wird von `scripts/appIcon.mjs` erzeugt: SVG-Quelle `public/favicon.svg`, PWA-Größen und Favicon über den Assets-Generator, randlose Icons für iPhone und „maskable“, Android-Launcher-Icons (normal, rund, adaptiv mit Hintergrundfarbe).

---

## 9. Qualitätssicherung

| Prüfung | Befehl | Inhalt |
|---|---|---|
| Typprüfung | `npm run typecheck` | strikter TypeScript-Compiler ohne Ausgabe |
| Linter | `npm run lint` | oxlint, Warnungen gelten als Fehler |
| Tests | `npm test` | Vitest |
| Alles | `npm run check` | Typprüfung + Linter + Tests (vor jedem Release) |

**Testarten**

- **Unit-Tests** für die reine Fachlogik: Progression mit allen Fällen, Startgewicht, Lasten, Gerätestufen, Teilen-Format, Text-Import, Backup, Statistik, Muskel-Empfehlungen, Cardio, Vorlagen (alle Übungsschlüssel existieren).
- **Datenbank-Tests** gegen eine echte Dexie-Datenbank in `fake-indexeddb`: Training starten/beenden, Rekorde, Plangewichte, Geräte, Import/Export.
- **Oberflächentests** (`*.ui.test.tsx`, jsdom): bedienen die App wie ein Nutzer über Rollen und Beschriftungen – Training, Pläne mit Gerätestufen, Backup, Seiten, Tages-Symbole.
- Stand: **41 Testdateien, 331 Tests**.

Die CI führt Lint und Tests vor jedem Ausrollen aus.

---

## 10. Entwicklungsregeln und Konventionen

| Regel | Grund |
|---|---|
| **Schema-Versionen nie ändern**, nur neue anhängen (mit `.upgrade` bei Datenmigration) | bestehende Datenbanken auf den Geräten müssen sicher migrieren |
| **Übungs-Schlüssel (`key`) nie ändern** | geteilte Pläne ordnen Übungen über den Schlüssel zu |
| **Tages-Symbol-Schlüssel nie umbenennen** | gespeicherte und geteilte Tage verweisen darauf |
| Eingebaute Übungen geändert → **`SEED_VERSION` erhöhen** | nur dann werden sie beim nächsten Start aktualisiert; eigene Übungen bleiben unberührt. Ausnahme: Wurde eine neue Katalog-Übung vorher per Plan-Import als eigene angelegt (gleicher Schlüssel), übernimmt die eingebaute Übung Pläne, Verlauf, Rekorde und Stern (`resolveKeyConflicts`) |
| **Gewichte intern in kg** | eine Quelle der Wahrheit, Einheit nur in der Anzeige |
| Fachlogik als **reine Funktionen** in `domain/` | testbar ohne Datenbank und Oberfläche |
| Plattform-Unterschiede **nur in `platform/`** | der übrige Code bleibt plattformneutral |
| Neue optionale Felder statt Umbau | ältere Backups und geteilte Dateien bleiben lesbar |
| Mehrschrittige Schreibvorgänge **in Transaktionen** | kein halber Zustand bei Fehlern |
| **Version bei jedem Update erhöhen** | Nutzer und Update-Hinweis erkennen neue Fassungen |
| Ausrollen nur per Versions-Tag | Änderungen erreichen das iPhone nur bewusst |

---

## 11. Glossar

| Begriff | Bedeutung |
|---|---|
| **Arbeitssatz** | regulärer Trainingssatz (zählt für Progression, Rekorde, Volumen) |
| **Aufwärmsatz** | leichter Satz vor den Arbeitssätzen; zählt nicht für Progression und Volumen |
| **Doppelte Progression** | erst Wiederholungen im Bereich steigern, dann Gewicht |
| **e1RM** | geschätztes Ein-Wiederholungs-Maximum nach Epley: Gewicht × (1 + Wdh./30) |
| **RIR** | *Reps in Reserve*: wie viele Wiederholungen noch möglich gewesen wären |
| **Ziel-RIR** | gewünschte Reserve je Satz (Standard 1) |
| **Gewichtsschritt** | kleinste Gewichtserhöhung einer Übung ohne Gerätestufen |
| **Gerätestufen** | real einstellbare Gewichte einer Maschine |
| **Zusatzstifte** | kleine Zusatzgewichte am Stapel für Zwischenstufen |
| **Eigengewicht (Gerät)** | Gewicht von Schlitten/Stange; nur Info beim Gerät, zählt nirgends mit |
| **Unterstützung** | negatives Gewicht bei Körpergewichtsübungen (z. B. Klimmzug-Maschine) |
| **Momentaufnahme** | im Training gespeicherte Kopie der Plan-Vorgaben |
| **Harte Sätze** | erledigte Arbeitssätze nah am Muskelversagen; Maß fürs Wochenvolumen |
| **Grund-/Isolationsübung** | mehrgelenkig (z. B. Bankdrücken) bzw. eingelenkig (z. B. Bizeps-Curl) |
| **PWA** | Progressive Web App: Webseite, die sich wie eine installierte App verhält |
| **Capacitor** | Hülle, die die Web-App als native Android-App verpackt |
| **IndexedDB / Dexie** | Datenbank im Browser bzw. Bibliothek darüber |
| **Service Worker** | Hintergrundskript der Web-App für Offline-Betrieb und Updates |

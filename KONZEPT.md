# SzaneGym – App-Konzept

> Offline-Gym-App für **zwei Nutzer** – als Android-App (Pixel 7 Pro) und als Web-App (iPhone) aus **einer gemeinsamen Codebasis** – zum Erstellen, Tracken und gegenseitigen Teilen von Trainingsplänen, mit automatischen Progressionsvorschlägen und wissenschaftlich fundiertem Hypertrophie-Training.

Stand: 06.12.2026 · Version 0.4

---

## 1. Rahmenbedingungen

| Punkt | Entscheidung |
|---|---|
| Nutzer | Du + ein Kumpel (privat, keine Store-Veröffentlichung) |
| Geräte | **Pixel 7 Pro:** installierbare Android-App (APK) · **iPhone:** Web-App (PWA), die über Safari zum Homescreen hinzugefügt wird |
| Codebasis | **Eine** – Web-Technik (TypeScript + React). Für Android wird dieselbe App mit Capacitor als echte App verpackt |
| Kosten | **0 €** – keine Apple-Lizenz, kein Play Store, kostenloses statisches Hosting für die Web-App |
| Server / Cloud / Account | **Keine.** Alle Daten liegen nur auf dem jeweiligen Handy. Der Hoster liefert nur die App-Dateien aus, nie eure Trainingsdaten |
| Internet | Nur einmalig zum Installieren bzw. für Updates. Danach komplett offline |
| Austausch | Pläne als Datei oder Code über **WhatsApp** senden und importieren (Android ↔ iPhone in beide Richtungen) |
| Trainingsphilosophie | Evidenzbasiertes Hypertrophietraining: 2–3 Arbeitssätze, 6–12 Wdh., nah am Muskelversagen |
| UI | So einfach wie möglich, Bedienung im Gym mit einer Hand |

**Leitprinzipien**

1. **Öffnen → Training starten → loggen.** Nichts steht dazwischen.
2. **Die App denkt mit:** Werte vom letzten Mal sind vorausgefüllt, die Progression wird vorgeschlagen.
3. **Soll und Ist:** Jeder Satz hat einen Zielwert (aus dem Plan bzw. Vorschlag) und den tatsächlich erreichten Wert.
4. **Weniger ist mehr:** Nur Funktionen, die ihr wirklich im Training braucht.

---

## 2. Wissenschaftliche Grundlage

Die Standardwerte der App orientieren sich am aktuellen Forschungsstand zum Muskelaufbau (u. a. Meta-Analysen zu Wiederholungsbereichen, Nähe zum Muskelversagen und Volumen). Jeder Wert ist pro Übung änderbar.

| Parameter | Standard in der App | Begründung |
|---|---|---|
| Wiederholungsbereich | **6–12** (pro Übung einstellbar) | Muskelaufbau ist über einen weiten Bereich ähnlich effektiv, solange nah am Versagen trainiert wird; 6–12 ist zeiteffizient und gut steuerbar |
| Arbeitssätze pro Übung | **2–3** | Wenige, harte Sätze; Gesamtvolumen über die Woche ist entscheidend |
| Intensität | **0–2 RIR** (Wiederholungen im Tank) | Nähe zum Versagen ist der zentrale Reiz bei geringem Volumen |
| Pausenzeit | **2:30** Grundübungen · **1:30** Isolationsübungen | Längere Pausen erhalten die Leistung in den Folgesätzen |
| Wochenvolumen | Zielkorridor **10–20 harte Sätze pro Muskel** | Dosis-Wirkungs-Beziehung, Anzeige in der Statistik |
| Progression | **Doppelte Progression** (erst Wdh., dann Gewicht) | Einfach, bewährt, passt zum Wdh.-Bereich |
| Übungsauswahl | Stabile Übungen mit großem Bewegungsumfang, Fokus auf die gedehnte Position | Stabile Übungen erlauben echtes Training bis nahe ans Versagen; Belastung in gedehnter Position zeigt in Studien Vorteile |

**Aufwärmsätze** werden geloggt, zählen aber weder für Progression noch für Volumen.

---

## 3. Funktionsumfang

### 3.1 Kernfunktionen (Version 1.0)

**A. Übungsbibliothek (kuratiert)**
- ~60 ausgewählte, evidenzbasierte Übungen (siehe Anhang A), je mit Muskelgruppe (primär/sekundär), Equipment, Typ (Grund-/Isolationsübung), kurzem Ausführungshinweis
- Markierung ⭐ „Empfohlen“ für Übungen mit besonders guter Studienlage / gedehnter Position
- Eigene Übungen anlegen
- Suche + Filter nach Muskelgruppe

**B. Trainingspläne**
- Plan → Trainingstage (z. B. „Oberkörper A“) → Übungen
- Pro Übung einstellbar:
  - Anzahl Arbeitssätze (Standard 3)
  - Wiederholungsbereich min–max (Standard 6–12)
  - Startgewicht (optional)
  - Ziel-RIR (Standard 1)
  - Pausenzeit
  - Gewichtsschritt für die Progression (z. B. 2,5 kg)
  - Notiz (z. B. „Sitz Stufe 4“)
- Reihenfolge per Drag & Drop, Supersätze optional
- Vorlagen zum Start: Ganzkörper 3×/Woche, Oberkörper/Unterkörper 4×/Woche, Push/Pull/Beine

**C. Gym-Modus (Live-Training)**
- Training starten mit einem Tap („Heute dran: Unterkörper A“)
- Pro Satz sichtbar: **Ziel** (grau) und **Ist** (Eingabe), vorausgefüllt mit dem Ziel
- Satz bestätigen mit einem Tap; abweichende Werte per großen +/− Buttons
- Optional pro Satz: **RIR** per Schnellauswahl (0 · 1 · 2 · 3+)
- Banner mit **Progressionsvorschlag** pro Übung (siehe Kapitel 4)
- „Letztes Mal“-Zeile pro Übung
- Pausentimer startet automatisch nach jedem Satz
  - **Bewusst ohne Ton und Vibration** (Nutzer trainieren mit Kopfhörern/Musik): nur optischer Countdown mit −15 s / +15 s / Überspringen; der Bildschirm bleibt im Training an (Wake Lock)
- Übung hinzufügen / tauschen / überspringen während des Trainings
- Bildschirm bleibt an (Wake Lock), jeder Satz wird sofort gespeichert (absturzsicher)
- Zusammenfassung am Ende: Dauer, Sätze, neue Rekorde, Vorschläge fürs nächste Mal

**D. Automatische Progression** → Kapitel 4

**E. Plan teilen & importieren (WhatsApp)** → Kapitel 5

**F. Verlauf & Fortschritt**
- Liste vergangener Trainings, bearbeitbar
- Pro Übung: Verlauf (Soll vs. Ist), Graph für Gewicht und geschätztes 1RM, persönliche Rekorde
- **Wochenvolumen pro Muskelgruppe** (harte Sätze, Ampel gegen den Korridor 10–20)

**G. Einstellungen & Backup**
- kg/lbs, Standard-Pausenzeiten, eigener Name (erscheint beim Teilen)
- **Vollständiges Backup** als Datei exportieren und wieder einspielen (z. B. in Google Drive / iCloud Drive / „Dateien“ oder per WhatsApp an sich selbst) – wichtig beim Handywechsel, da es keinen Server gibt
- **Backup-Erinnerung** alle 2 Wochen (besonders wichtig auf dem iPhone, siehe Kap. 9.3)

### 3.2 Später (optional)

- Plattenrechner und Aufwärmsatz-Rechner
- Körpergewicht tracken
- Trainingszusammenfassung als Text per WhatsApp an den Kumpel schicken („Heute: Beinpresse 140 kg × 12 🏆“)
- Android: laufende Benachrichtigung mit Live-Countdown und aktueller Übung (kleines eigenes Capacitor-Plugin in Kotlin)
- Android: Health Connect (Trainings/Körpergewicht)

### 3.3 Bewusst nicht enthalten

Server mit Nutzerdaten, Accounts, Cloud-Sync, Social Feed, Ernährung, Werbung, Store-Veröffentlichung, Smartwatch-Apps, Homescreen-Widgets.

---

## 4. Automatische Progression

### 4.1 Prinzip: Doppelte Progression

1. Bei gleichem Gewicht wird versucht, die **Wiederholungen** von Training zu Training zu steigern.
2. Erreicht man die **Obergrenze** des Wiederholungsbereichs (z. B. 12), schlägt die App eine **Gewichtserhöhung** vor. Die Wiederholungen starten dann wieder weiter unten im Bereich.

### 4.2 Entscheidungslogik

Ausgewertet werden nach jedem Training die **Arbeitssätze** einer Übung (Ist-Werte).

```
Gegeben: Wdh.-Bereich [min, max], Gewichtsschritt s, Auslöser-Modus

WENN Auslöser erfüllt (siehe 4.3):
    → Vorschlag GEWICHT ↑ : neues Gewicht = Gewicht + s
      Ziel-Wdh. = geschätzt aus e1RM (mind. min), typischerweise min…min+2
SONST WENN alle Sätze ≥ min:
    → Vorschlag WDH. ↑ : gleiches Gewicht, je Satz Ziel = letzte Ist-Wdh. + 1
      (höchstens max)
SONST WENN Ist-Wdh. < min in 2 Trainings in Folge:
    → Hinweis GEWICHT ↓ : Gewicht − s (bzw. ca. −5 %), "Technik/Erholung prüfen"
SONST:
    → Gewicht halten, gleiche Ziele erneut versuchen
```

### 4.3 Auslöser für die Gewichtserhöhung (für alle Übungen gleich)

Mehr Gewicht gibt es erst, wenn **alle geplanten Arbeitssätze** das Wdh.-Maximum erreichen (bei 2 Sätzen: 2 von 2). So wird ein neues Gewicht erst eingearbeitet, statt nach einem guten Satz sofort weiterzuspringen. (Bis Version 0.29 gab es pro Übung „Mehrheit/Alle/Erster“; die Einstellung bleibt in den Daten, wird aber nicht mehr ausgewertet.)

- Fehlende Sätze (weniger gemacht als geplant) zählen als nicht geschafft.
- Ein Satz mit gesenktem Gewicht zählt als nicht geschafft (z. B. 100 × 12, 100 × 12, 90 × 12 → kein Gewicht ↑).

> Beispiel (Bereich 8–12, 3 Sätze, Schritt 2,5 kg):
> Woche 1: 80 kg × 11, 10, 8 → Vorschlag: 80 kg × 12, 11, 9 (Wdh. ↑)
> Woche 2: 80 kg × 12, 12, 9 → noch nicht alle bei max → 80 kg × 12, 12, 10 (Wdh. ↑)
> Woche 3: 80 kg × 12, 12, 12 → **82,5 kg × 10, 10, 10** (Gewicht ↑, e1RM-basiert)

**Gewicht ↓** (zweimal hintereinander unter dem Minimum): rund 5 % leichter, mindestens ein Schritt, immer auf einem einstellbaren Gewicht – bei freien Gewichten ganze Schritte vom bisherigen Gewicht (102,5 → 95 kg), bei Geräten die höchste Stufe ≤ 95 % (Latzug 130 → 120 kg). Das gilt auch auf der höchsten Gerätestufe.

**Startgewicht** (aus dem Plan oder geschätzt) wird bei Geräten auf die nächstliegende Stufe gesetzt.

### 4.4 Optionaler RIR-Filter

RIR ist **optional**: Pro Satz kann per Schnellauswahl (0 · 1 · 2 · 3+) eingetragen werden, muss aber nicht. In den Einstellungen lässt sich die RIR-Zeile ganz ausblenden. Die Progression funktioniert auch komplett ohne RIR.


Wenn RIR geloggt wird: Eine Gewichtserhöhung wird nur vorgeschlagen, wenn die Sätze tatsächlich hart waren (RIR ≤ Ziel-RIR + 1). Wurde bei RIR 4 noch 12 geschafft, schlägt die App direkt einen größeren Sprung vor (2× Schritt).

### 4.5 Gewichtsschritte

Standardschritte je Equipment, pro Übung änderbar:

| Equipment | Schritt |
|---|---|
| Langhantel | 2,5 kg |
| Kurzhanteln | 2 kg (je Hantel) |
| Maschine / Kabelzug | 2,5 kg oder 1 Stufe |
| Körpergewicht | keine Gewichtserhöhung → Vorschlag: Zusatzgewicht oder Wdh.-Bereich anheben |

Wenn das nächste Gewicht im Gym nicht existiert (z. B. Kurzhanteln 22 → 24 kg zu groß), kann der Vorschlag mit einem Tap verworfen werden; die App schlägt dann weiter Wdh.-Steigerung vor („über max hinaus“).

### 4.6 Darstellung im Gym-Modus

```
┌──────────────────────────────────────────────┐
│ Beinpresse                              ⋮    │
│ ⬆ Gewicht erhöhen: 145 kg (statt 140 kg)     │
│   Letztes Mal: 140 × 12 · 140 × 12   [OK] [✕]│
├────┬──────────────┬──────────────┬───────────┤
│Satz│ Ziel         │ Ist          │           │
│ W  │ 70 × 10      │ 70 × 10      │  ✓        │
│ 1  │ 145 × 9      │ [145] [ 9 ]  │ ( ○ )     │
│ 2  │ 145 × 9      │  145    9    │   ○       │
├────┴──────────────┴──────────────┴───────────┤
│ RIR:  [0] [1] [2] [3+]                        │
│ ⏱ Pause 1:48   [−15s] [+15s] [Überspringen]  │
└──────────────────────────────────────────────┘
```

Der Vorschlag ist immer nur ein Vorschlag: übernehmen, ändern oder verwerfen. Geloggt werden immer die tatsächlichen Werte.

---

## 5. Plan teilen & importieren per WhatsApp

### 5.1 Ablauf

**Senden**
```
Plan öffnen → ⋮ → „Plan teilen“
  → Optionen: [ ] Gewichte mitsenden (Standard: aus, da ihr unterschiedlich stark seid)
  → Teilen-Menü (Android und iPhone) → WhatsApp → Kontakt auswählen → senden
```
Gesendet wird eine kleine Datei `Oberkörper-Unterkörper.szanegym` (wenige KB) – funktioniert auf beiden Geräten über das System-Teilen-Menü.

Zusätzlich gibt es zwei Text-Varianten, die als normale WhatsApp-Nachricht ankommen:

| Variante | Inhalt | Wofür |
|---|---|---|
| **Als Code teilen** | Komprimierter Text `SZANEGYM:…` (eine Nachricht) | Schnellster und zuverlässigster Import, vor allem aufs iPhone |
| **Als lesbaren Text teilen** | Übersichtliche Übungsliste | Zum Anschauen ohne App |

```
🏋️ Oberkörper A (SzaneGym)
1. Bankdrücken – 3 × 6–10 · 2:30 Pause
2. Brustgestütztes Rudern – 3 × 8–12 · 2:30
3. Schrägbankdrücken KH – 2 × 8–12 · 2:00
…
Ziel: 0–2 Wdh. vor Muskelversagen
```

**Empfangen auf Android (Pixel)**
```
WhatsApp: Datei antippen → „Öffnen mit SzaneGym“ (oder Teilen → SzaneGym)
  → Import-Vorschau → [Importieren]
```

**Empfangen auf dem iPhone (Web-App)**
Eine Web-App kann sich auf dem iPhone nicht als „Öffnen mit …“-Ziel registrieren. Deshalb:
```
Variante A – Code (empfohlen):
  WhatsApp: Code-Nachricht lange drücken → Kopieren
  → SzaneGym öffnen → Pläne → „Importieren“ → „Code einfügen“
  → Import-Vorschau → [Importieren]

Variante B – Datei:
  WhatsApp: Datei antippen → Teilen → „In Dateien sichern“
  → SzaneGym → Pläne → „Importieren“ → „Datei wählen“ → Datei auswählen
  → Import-Vorschau → [Importieren]
```

**Import-Vorschau** (überall gleich)
```
„Plan 'Oberkörper/Unterkörper' von <Name>
 4 Trainingstage · 22 Übungen“
[Importieren]  [Abbrechen]
```

### 5.2 Importregeln

- Ein importierter Plan ist eine **unabhängige Kopie**. Spätere Änderungen beim Absender ändern nichts beim Empfänger.
- Übungen werden über einen **stabilen Schlüssel** zugeordnet (z. B. `bench_press_barbell`). Alle benutzten Übungen werden mitgeschickt (`exercises`); fehlende (eigene oder neuere) legt der Empfänger automatisch an.
- Gibt es den Plan schon (gleiche Plan-ID aus früherem Import): Auswahl **„Aktualisieren“** oder **„Als Kopie importieren“**.
- Bei gleichem Namen wird automatisch ergänzt: „Push A (von Max)“.
- Gewichte werden nur übernommen, wenn der Absender sie mitgeschickt hat. Sonst übernimmt die App deine eigenen „Letztes Mal“-Werte für diese Übungen.
- Ungültige oder beschädigte Dateien → verständliche Fehlermeldung, nichts wird verändert.

### 5.3 Dateiformat (Version 1)

```json
{
  "format": "szanegym.plan",
  "version": 1,
  "exportedAt": "2026-12-06T18:30:00Z",
  "author": "Name aus Einstellungen",
  "plan": {
    "id": "8f1c…-uuid",
    "name": "Oberkörper/Unterkörper",
    "days": [
      {
        "name": "Oberkörper A",
        "exercises": [
          {
            "exerciseKey": "bench_press_barbell",
            "sets": 3,
            "repMin": 6,
            "repMax": 10,
            "targetRir": 1,
            "restSeconds": 150,
            "weightStep": 2.5,
            "progressionTrigger": "majority",
            "weight": null,
            "supersetGroup": null,
            "notes": ""
          }
        ]
      }
    ]
  },
  "exercises": [
    {
      "key": "custom_7a2e…",
      "name": "Hackenschmidt-Kniebeuge (Gym XY)",
      "primaryMuscle": "quads",
      "secondaryMuscles": ["glutes"],
      "equipment": "machine",
      "category": "compound"
    }
  ]
}
```

- `version` erlaubt spätere Formatänderungen, ohne alte Dateien unbrauchbar zu machen.
- Der Text-Code ist dieselbe JSON-Struktur, komprimiert und Base64-kodiert.
- Das vollständige Backup (Kap. 3.1 G) nutzt ein eigenes Format `szanegym.backup` mit allen Plänen, Trainings und Einstellungen.

### 5.4 Technische Umsetzung

Die gesamte Logik (Format, Validierung, Mapping, Import) ist plattformneutral in TypeScript. Nur das „Wie kommt die Datei rein/raus“ unterscheidet sich – gekapselt hinter einem `ShareService`-Interface mit zwei Implementierungen:

| Aufgabe | Android (Capacitor) | iPhone (Web-App) |
|---|---|---|
| Datei teilen | `@capacitor/filesystem` + `@capacitor/share` | Web Share API: `navigator.share({ files })` |
| Text / Code teilen | `@capacitor/share` | `navigator.share({ text })`, Fallback: in Zwischenablage kopieren |
| Datei empfangen | Intent-Filter `ACTION_VIEW`/`ACTION_SEND` im Manifest + kleines Plugin (Community-Plugin für Send-Intents oder ~50 Zeilen eigener Kotlin-Code); WhatsApp liefert oft `application/octet-stream` → Inhalt prüfen | nicht möglich → Dateiauswahl (`<input type="file">`) |
| Code einfügen | Textfeld + „Einfügen“ (`@capacitor/clipboard`) | Textfeld + Einfügen (Clipboard API nach Tippen) |
| Validierung | `zod`-Schema | gleich |
| Komprimierung Code | `fflate` (GZIP) + Base64url | gleich |

> Datei-Austausch Pixel ↔ iPhone ist die heikelste Stelle → als Prototyp früh testen (Phase 1).

---

## 6. UI/UX-Konzept

### 6.1 Navigation – nur 3 Tabs

| Tab | Inhalt |
|---|---|
| **Training** | Großer Button „Training starten: Unterkörper A“, Wochenübersicht (✓ erledigte Tage), letzte Rekorde |
| **Pläne** | Eigene und importierte Pläne, Import-Button, Teilen |
| **Fortschritt** | Verlauf, Übungsgraphen, Wochenvolumen pro Muskel |

Einstellungen über das ⚙ oben rechts. Während eines laufenden Trainings: Leiste über den Tabs („Unterkörper A · 32:10 · Pause 1:05“).

### 6.2 Designregeln

- Dark Mode als Standard, hoher Kontrast, große Zahlen (≥ 28 pt)
- Ein eigenes, schlichtes Design für beide Geräte (kein Plattform-Look nötig); Safe Areas (Notch, Home-Indikator) beachten
- Touch-Ziele ≥ 48–56 px, wichtige Buttons im Daumenbereich unten
- Zahleneingabe über +/− und Nummernblock, keine Tastatur
- Keine Bestätigungsdialoge für Kleinigkeiten → „Rückgängig“-Leiste
- Klare Farbsprache: **Grau** = Ziel · **Weiß** = Ist · **Grün** = erreicht/übertroffen · **Orange** = unter Ziel · **Blau** = Progressionsvorschlag
- Leere Zustände erklären, was zu tun ist („Noch kein Plan – Vorlage wählen oder Plan importieren“)

### 6.3 Screens

1. Training (Start)
2. Gym-Modus (Live-Training)
3. Trainings-Zusammenfassung
4. Pläne-Liste → Plan-Detail → Trainingstag-Editor → Übungs-Einstellungen
5. Übungsbibliothek (Auswahl beim Hinzufügen)
6. Import-Vorschau
7. Fortschritt: Verlauf · Übungsdetail · Wochenvolumen
8. Einstellungen / Backup

---

## 7. Datenmodell

```
Exercise
  id (UUID), key (stabil, z. B. "bench_press_barbell"), name,
  primaryMuscle, secondaryMuscles[], equipment, category [compound|isolation],
  type [weight_reps|reps|time], isRecommended, isCustom, cue, defaultWeightStep

Plan
  id (UUID), name, isActive, author, importedFrom (nullable), importedAt,
  createdAt, updatedAt, archivedAt

PlanDay
  id, planId, name, orderIndex

PlanExercise                         ← Einstellungen pro Übung im Plan
  id, planDayId, exerciseId, orderIndex, supersetGroup,
  sets, repMin, repMax, targetRir, restSeconds,
  startWeight (nullable), weightStep, progressionTrigger [majority|all_sets|first_set], notes

Workout
  id, planDayId (nullable), name, startedAt, endedAt (nullable = läuft), notes

WorkoutExercise
  id, workoutId, exerciseId, planExerciseId (nullable), orderIndex, notes,
  suggestionType [weight_up|reps_up|weight_down|hold],   ← Vorschlag zu Beginn
  suggestionAccepted (bool)

WorkoutSet                           ← Soll vs. Ist
  id, workoutExerciseId, orderIndex, setType [warmup|working|drop],
  targetWeight, targetReps,          ← Ziel (aus Plan/Vorschlag)
  actualWeight, actualReps,          ← tatsächlich erreicht
  rir (nullable), completedAt (nullable = offen)

PersonalRecord (Cache)
  exerciseId, type [max_weight|e1rm|reps_at_weight], value, workoutSetId, achievedAt

Settings (Key-Value)
```

**Entscheidungen**

- Ein Training ist eine **Momentaufnahme** des Plans → Planänderungen verfälschen nie den Verlauf.
- **UUIDs** überall → importierte Pläne kollidieren nie mit eigenen.
- Gewichte intern in kg.
- Der Progressionsvorschlag wird **beim Start** einer Übung aus dem letzten Training berechnet und im `WorkoutExercise` festgehalten (nachvollziehbar im Verlauf).

**Formeln**
- Geschätztes 1RM (Epley): `e1RM = Gewicht × (1 + Wdh./30)`
- Ziel-Wdh. nach Gewichtserhöhung: `Wdh. = 30 × (e1RM / neuesGewicht − 1)`, abgerundet, begrenzt auf [min, max]
- Wochenvolumen: harte Arbeitssätze, primärer Muskel = 1, sekundärer = 0,5

---

## 8. Technik

### 8.1 Ansatz: Eine Web-Codebasis, zwei Auslieferungen

```
                ┌──────────────────────────────────────┐
                │  SzaneGym – eine Codebasis           │
                │  TypeScript · React · Vite           │
                │  Domain-Logik · UI · IndexedDB       │
                └───────────────┬──────────────────────┘
                                │ npm run build
                ┌───────────────┴───────────────┐
                ▼                               ▼
   ┌─────────────────────────┐     ┌─────────────────────────┐
   │ Android-App (APK)       │     │ Web-App (PWA)           │
   │ Capacitor-Hülle         │     │ statisch gehostet       │
   │ + native Plugins:       │     │ (GitHub Pages)          │
   │   Benachrichtigungen,   │     │ Service Worker = offline│
   │   Teilen/Empfangen,     │     │ „Zum Home-Bildschirm“   │
   │   Vibration, Wake Lock  │     │                         │
   │ → Pixel 7 Pro           │     │ → iPhone (Safari)       │
   └─────────────────────────┘     └─────────────────────────┘
```

**Warum so?**
- **Eine Codebasis** statt Kotlin-App + separater Web-App → halber Aufwand, beide bekommen jedes Feature gleichzeitig.
- **Capacitor** verpackt die Web-App als echte Android-App. Dadurch bekommt dein Pixel, was eine reine Web-App nicht kann: zuverlässiger Pausen-Alarm bei gesperrtem Handy und „Öffnen mit SzaneGym“ aus WhatsApp. Fehlt mal etwas, kann man ein kleines Plugin in Kotlin schreiben.
- **iPhone ohne Apple-Lizenz:** Die PWA wird einfach über Safari auf den Homescreen gelegt und läuft dann wie eine App, auch offline.

Plattformunterschiede werden in einer dünnen Schicht `platform/` gekapselt (siehe 8.3). Der Rest der App weiß nicht, auf welchem Gerät sie läuft.

### 8.2 Stack

| Bereich | Wahl |
|---|---|
| Sprache / Build | TypeScript, Vite |
| UI-Framework | React |
| Routing | React Router |
| Styling / Komponenten | Tailwind CSS, Radix UI (barrierearme Basis-Komponenten), lucide-Icons |
| App-Zustand | Zustand (laufendes Training, Timer) |
| Datenbank (lokal) | **Dexie.js** auf IndexedDB – läuft identisch im Browser und in der Android-App; Schema-Versionen für Migrationen; `liveQuery` für reaktive Ansichten |
| Formulare / Validierung | react-hook-form + zod (auch fürs Import-Format) |
| Drag & Drop | dnd-kit (Touch-tauglich) |
| Diagramme | Recharts |
| Komprimierung (Teilen-Code) | fflate |
| Offline / PWA | vite-plugin-pwa (Workbox): Precaching aller Dateien, Manifest, Icons, Update-Hinweis |
| Android-Hülle | **Capacitor** + Plugins: `local-notifications`, `share`, `filesystem`, `clipboard`, `haptics`, `app`, `status-bar`, Community `keep-awake`, Send-Intent-Plugin (oder eigenes) |
| Tests | Vitest (Domain-Logik), Testing Library (Komponenten), **Playwright mit Chromium und WebKit** (E2E; WebKit ≈ Safari-Engine, ersetzt einen Mac weitgehend) |
| Hosting Web-App | GitHub Pages (kostenlos, HTTPS, automatisches Deployment per GitHub Actions bei jedem Push; Repo muss öffentlich sein – es liegt nur Code darin, keine Nutzerdaten) |

### 8.3 Architektur

```
UI (React-Screens, Komponenten)
   │
State (Zustand: aktives Training, Timer)
   │
Domain-Logik (reines TypeScript, ohne Browser-/Capacitor-Abhängigkeit, voll getestet)
   • progression.ts   – Vorschläge berechnen (alle Sätze am Maximum etc.)
   • records.ts       – PRs, e1RM
   • volume.ts        – Wochenvolumen
   • shareFormat.ts   – Export/Import, Validierung, Mapping
   │
Daten (Repositories → Dexie → IndexedDB)
   │
platform/  ← einziger Ort mit Plattform-Weichen
   • ShareService          Android: Capacitor Share/Intent · Web: Web Share API / Dateiauswahl
   • WakeLockService       Android: keep-awake · Web: Screen Wake Lock API
   • StorageGuard          Web: navigator.storage.persist() + Backup-Erinnerung
```

Auswahl der Implementierung über `Capacitor.isNativePlatform()`.

**Wichtige Prinzipien**
- Jeder abgehakte Satz wird **sofort** in IndexedDB geschrieben → absturzsicher, auf beiden Geräten.
- Der Pausentimer speichert nur einen **Endzeitpunkt** (`restEndsAt`). Die Anzeige rechnet `restEndsAt − jetzt` → stimmt auch nach Sperren, Hintergrund oder Neuladen.
  - **Kein Ton, keine Vibration, keine Benachrichtigung** – bewusste Entscheidung (Kopfhörer/Musik). Der Bildschirm bleibt per Wake Lock an; bei 0:00 verschwindet der Timer.

### 8.4 Projektstruktur

```
SzaneGym/
├─ src/
│  ├─ app/                    # Routing, Layout, Tabs, Providers
│  ├─ features/
│  │  ├─ training/            # Start-Tab
│  │  ├─ workout/             # Gym-Modus
│  │  ├─ plans/               # Pläne, Editor, Import-Vorschau
│  │  ├─ progress/            # Verlauf, Graphen, Volumen
│  │  └─ settings/            # Einstellungen, Backup
│  ├─ domain/                 # progression, records, volume, shareFormat (+ *.test.ts)
│  ├─ db/                     # Dexie-Schema, Migrationen, Repositories, seed/exercises.ts
│  ├─ platform/               # Notification-, Share-, WakeLock-, Haptics-Services
│  ├─ components/ui/          # Button, Stepper, SetRow, RestTimerBar …
│  └─ stores/                 # Zustand
├─ public/                    # Icons, Manifest-Assets, Töne
├─ android/                   # von Capacitor generiert (Android-Studio-Projekt)
├─ e2e/                       # Playwright-Tests
├─ capacitor.config.ts
├─ vite.config.ts             # inkl. PWA-Konfiguration
└─ package.json
```

---

## 9. Installation & Updates (0 €)

### 9.1 Web-App hosten (für das iPhone)
- Code in einem GitHub-Repo (im kostenlosen Tarif **öffentlich** – nur der Quellcode, keine Trainingsdaten).
- Der Workflow `.github/workflows/deploy.yml` testet, baut (mit Basis-Pfad `/<repo-name>/`) und veröffentlicht bei jedem Push auf `main` automatisch auf **GitHub Pages**, z. B. unter `https://<benutzer>.github.io/szanegym/`.
- Einmalig im Repo: *Settings → Pages → Source: „GitHub Actions“*.
- Ausgeliefert werden **nur die App-Dateien** (HTML/JS/CSS/Icons). Trainingsdaten verlassen nie das Handy.

### 9.2 Pixel 7 Pro (Android-App)
- `npm run build` → `npx cap sync android` → in Android Studio öffnen → auf dem Pixel starten (USB/WLAN-Debugging).
- Für den Alltag: **signierte Release-APK** bauen und installieren. Den Keystore sicher aufbewahren – ohne ihn sind Updates ohne Datenverlust nicht möglich.
- **Updates:** neue APK drüber installieren, Daten bleiben erhalten.
- Berechtigungen beim ersten Training: Benachrichtigungen, exakte Alarme (in den Android-Einstellungen freigeben).

### 9.3 iPhone (Web-App)
1. Die URL in **Safari** öffnen.
2. Teilen → **„Zum Home-Bildschirm“**.
3. Ab jetzt über das Icon starten: Vollbild, ohne Browserleiste, offline.

**Updates** kommen automatisch: Ist beim Öffnen Internet da, lädt die App die neue Version im Hintergrund und zeigt „Neue Version – neu laden“.

**Was auf dem iPhone anders ist**

| Thema | Verhalten | Umgang damit |
|---|---|---|
| Pausentimer bei gesperrtem Handy | Kein Alarm möglich – aber auch nicht gewünscht (kein Ton/Vibration, siehe Kap. 3.1 C) | Bildschirm bleibt im Training an; Countdown ist sichtbar |
| Ton im Lautlos-Modus | Kann stummgeschaltet sein | Audio-Session auf „Wiedergabe“ setzen (neuere iOS-Versionen), auf dem Gerät testen; zusätzlich optischer Alarm (Bildschirm blinkt) |
| Vibration | Nicht verfügbar | Ton + optisches Feedback |
| „Öffnen mit SzaneGym“ aus WhatsApp | Nicht möglich | Code einfügen oder Datei über „Dateien“ wählen (Kap. 5.1) |
| Datenspeicher | Bleibt erhalten, solange die App auf dem Homescreen ist; **wird gelöscht, wenn man das Icon entfernt** | Dauerhaften Speicher anfordern, Backup-Erinnerung alle 2 Wochen |
| Akku | Bildschirm dauerhaft an kostet etwas Akku | Im Gym-Modus abgedunkelter Dark Mode; Wake Lock endet mit dem Training |

> Für dein Pixel gelten diese Einschränkungen **nicht**, weil es die Capacitor-App bekommt.

---

## 10. Qualitätssicherung

| Was | Wie |
|---|---|
| Progressionslogik | Vitest mit vielen Szenarien (alle Sätze am Maximum, fehlende/abgespeckte Sätze, Grenzfälle, Körpergewicht, RIR-Filter) |
| Import/Export | Tests: Hin- und Rückweg identisch, kaputte Dateien/Codes, alte Versionen, doppelter Import |
| Datenbank | Tests für Dexie-Migrationen (Daten überleben jedes Update) |
| E2E | Playwright in **Chromium und WebKit**: Plan erstellen → Training → Verlauf |
| Austausch Pixel ↔ iPhone | Manuell: Datei und Code in **beide** Richtungen per WhatsApp |
| Timer | Android: sperren, Hintergrund, Akku-Sparmodus · iPhone: Lautlos-Schalter, App kurz verlassen und zurück |
| Offline | Flugmodus auf beiden Geräten: App starten, trainieren, speichern |
| Absturzsicherheit | App mitten im Training beenden → fortsetzen |
| Praxis | Ihr beide im echten Training, Notizen zu Reibungspunkten |

---

## 11. Roadmap

| Phase | Dauer (nebenbei) | Inhalt | Ergebnis |
|---|---|---|---|
| **0 – Setup** | 1 Woche | Vite + React + TS, Tailwind, Routing, Dexie + Übungs-Seed, PWA-Konfiguration, GitHub-Pages-Deployment, Capacitor-Android-Projekt | **App läuft auf beiden Handys** (Pixel als APK, iPhone vom Homescreen) |
| **1 – Pläne + Teilen-Prototyp** | 2 Wochen | Übungsbibliothek, Plan-Editor mit allen Übungseinstellungen, Vorlagen, Teilen als Datei/Code/Text, Import in beide Richtungen | Pläne bauen und austauschen |
| **2 – Gym-Modus** | 2–3 Wochen | Live-Training, Soll/Ist, RIR optional, Pausentimer (Android-Benachrichtigung / iPhone-Ton), Wake Lock, Absturzsicherheit, Zusammenfassung | **Erstes echtes Training für euch beide** |
| **3 – Auto-Progression** | 1–2 Wochen | Progressionslogik inkl. Tests, Vorschlagsbanner, Auslöser-Modi, Gewichtsschritte | App schlägt Steigerungen vor |
| **4 – Fortschritt** | 1–2 Wochen | Verlauf, Graphen, Rekorde, Wochenvolumen pro Muskel | Fortschritt sichtbar |
| **5 – Feinschliff** | 1 Woche | Backup/Restore + Erinnerung, Update-Hinweis, App-Icon, signierte Release-APK, Bugfixes aus dem Gym | **Version 1.0** |
| **6 – Extras** | optional | Plattenrechner, Körpergewicht, Live-Countdown-Benachrichtigung (Android), Health Connect | – |

---

## 12. Getroffene Entscheidungen

| Thema | Entscheidung |
|---|---|
| Plattform | **Eine Web-Codebasis** (TypeScript + React): Android als Capacitor-App (APK), iPhone als PWA – 0 € |
| Server / Cloud | Keine Nutzerdaten auf Servern – alles offline; nur statisches Hosting der App-Dateien |
| Datenbank | Dexie.js / IndexedDB auf beiden Geräten |
| Austausch | Datei, Code oder lesbarer Text per WhatsApp; iPhone importiert per Code-Einfügen oder Dateiauswahl |
| Auslöser Gewichtserhöhung | **Alle geplanten Arbeitssätze** erreichen max (2 von 2, 3 von 3); gilt für alle Übungen |
| RIR | Optional, ausblendbar |
| Entwickler-Setup | Vorkenntnisse vorhanden, Android Studio installiert (für den Android-Build); zusätzlich Node.js nötig |

---

## Anhang A – Startübungen (Auswahl, ⭐ = empfohlen)

| Muskel | Übungen |
|---|---|
| **Brust** | ⭐ Bankdrücken (LH) · ⭐ Schrägbankdrücken (KH) · ⭐ Maschinen-Brustpresse · Kabel-Flys / Butterfly · ⭐ Dips (Brustfokus) · Liegestütz |
| **Rücken (Lat)** | ⭐ Latzug (neutral/breit) · ⭐ Klimmzüge · Lat-Pullover am Kabel · Einarmiger Kabelzug |
| **Rücken (oberer)** | ⭐ Brustgestütztes Rudern (Maschine/KH) · ⭐ Kabelrudern sitzend · Langhantelrudern · Reverse Flys |
| **Schultern** | ⭐ Kabel-Seitheben · Seitheben (KH) · ⭐ Maschinen-Schulterdrücken · Schulterdrücken (KH) · Face Pulls |
| **Bizeps** | ⭐ Bayesian Curls (Kabel hinter dem Körper) · ⭐ Schrägbank-Curls (KH) · Preacher Curls · Hammer Curls · Langhantelcurls |
| **Trizeps** | ⭐ Überkopf-Trizepsdrücken (Kabel/KH) · ⭐ Skull Crusher (SZ) · Trizepsdrücken am Kabel · Dips |
| **Quadrizeps** | ⭐ Kniebeuge · ⭐ Hackenschmidt-Kniebeuge · ⭐ Beinpresse · ⭐ Beinstrecker (zurückgelehnt) · Bulgarische Split Squats |
| **Beinbizeps** | ⭐ Sitzender Beinbeuger · ⭐ Rumänisches Kreuzheben · Liegender Beinbeuger · Nordic Curls |
| **Gesäß** | ⭐ Hip Thrust · ⭐ Bulgarische Split Squats · Kabel-Kickbacks · Abduktoren-Maschine |
| **Waden** | ⭐ Wadenheben stehend (volle Dehnung) · Wadenheben an der Beinpresse · Wadenheben sitzend |
| **Bauch** | ⭐ Kabel-Crunches · ⭐ Hängendes Beinheben · Ab-Wheel |

## Anhang B – Vorlage „Oberkörper/Unterkörper“ (4×/Woche)

| Tag | Übungen (Sätze × Wdh.-Bereich) |
|---|---|
| **Oberkörper A** | Bankdrücken 3×6–10 · Brustgestütztes Rudern 3×8–12 · Schrägbank KH 2×8–12 · Latzug 2×8–12 · Kabel-Seitheben 3×10–15 · Überkopf-Trizeps 2×8–12 · Bayesian Curls 2×8–12 |
| **Unterkörper A** | Kniebeuge oder Hackenschmidt 3×6–10 · Rumänisches Kreuzheben 3×6–10 · Beinstrecker 2×10–15 · Sitzender Beinbeuger 2×8–12 · Wadenheben 3×8–12 |
| **Oberkörper B** | Maschinen-Schulterdrücken 3×6–10 · Klimmzüge/Latzug 3×6–10 · Brustpresse 2×8–12 · Kabelrudern 2×8–12 · Seitheben 3×10–15 · Skull Crusher 2×8–12 · Schrägbank-Curls 2×8–12 |
| **Unterkörper B** | Beinpresse 3×8–12 · Hip Thrust 3×8–12 · Bulgarische Split Squats 2×8–12 · Liegender Beinbeuger 2×8–12 · Wadenheben sitzend 3×10–15 · Kabel-Crunches 2×10–15 |

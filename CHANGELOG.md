# Changelog

Format nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/), Versionen nach
[Semantic Versioning](https://semver.org/lang/de/). Ältere Versionen (bis 0.39.0) stehen in den Commit-Texten.
„Neu“ ist die Quelle für das Fenster „Neu in dieser Version“ (`src/app/whatsNew.ts`).

## [0.42.0] – 2026-12-29

### Neu
- Sitzhöhe im Training immer eintragbar (Maschine, Kabel, Multipresse), auch ohne zugeordnetes Gerät.
- Gesamtsumme je Training klein und grau im Verlauf einer Übung, bei „Zuletzt an …“ und in der zugeklappten Übung („zuletzt 1.040 kg“).

### Geändert
- Übungsnamen aufgeteilt: schlanker Titel, darunter die Ausführung (Maschine, Kabel, Kurzhantel …). Gespeicherte Namen bleiben unverändert.

### Behoben
- Sitzhöhe im Training wird schon beim Tippen gespeichert, nicht erst beim Verlassen des Felds.

## [0.41.1] – 2026-12-26

### Geändert
- Persönliche Rekorde zeigen nur noch den Pokal, ohne „PR“; im Training steht er neben dem Ergebnis statt darunter.
- Einstellungen: Erklärtexte unter „Profilbild“ und „Dein Name“ entfernt.

## [0.41.0] – 2026-12-26

### Neu
- Gewicht, Gewichtsschritt und Gerät gehören zur Übung: Eine Änderung gilt an allen Trainingstagen. Sätze, Wdh., Pause und
  Aufwärmsätze bleiben je Tag.
- Verlauf im Training zeigt zusätzlich, was zuletzt an diesem Trainingstag gemacht wurde.
- Jedes Gerät führt sein eigenes Gewicht.

### Geändert
- Arbeitsgewicht ist das höchste Gewicht, mit dem ein Satz das Wdh.-Minimum erreicht hat (vorher: das häufigste).
- Geschafftes Gewicht wird nicht mehr auf eine Gerätestufe gerundet.
- Wer das Wdh.-Maximum in einem Satz schon übertroffen hat, behält diesen Wert als Ziel.
- Weniger Gewicht gibt es erst, wenn kein Satz mehr das Minimum erreicht.
- Getrennte Wdh.-Bereiche (z. B. 5–6 und 12–15) haben getrennte Gewichte.

### Behoben
- Sätze eines anderen Trainingstags wurden am heutigen Wdh.-Bereich gemessen.
- Wdh.-Ziele stammten teils von Sätzen mit einem anderen Gewicht.

## [0.40.1] – 2026-12-26

### Geändert
- Das Eigengewicht des Geräts (Schlitten, Stange) steht nur noch beim Gerät und wird nirgends mehr mitgerechnet:
  Aufwärmsätze, Prozentanzeige und Volumen beziehen sich allein auf das eingetragene Gewicht, auch bei alten Trainings.

## [0.40.0] – 2026-12-26

### Neu
- „Rückgängig“ (5 Sekunden) nach dem Löschen von Sätzen, Planübungen und Körperdaten.
- Datum, Beginn und Dauer eines abgeschlossenen Trainings lassen sich ändern.
- Geschätztes Trainingsende: dein Tempo fließt nach und nach ein, die Zeit steht während der Pause still.
- Gewichtsschritte 4, 10 und 20 kg, eigene Schritte in lbs.
- „Neu in dieser Version“ nach einem Update und unter Einstellungen → Info.
- iPhone: sucht auch beim Zurückkehren in die App nach einer neuen Version.

### Geändert
- Trefferflächen im Training mindestens 44 × 44 px.
- Historie: Der aktuelle Monat ist aufgeklappt.
- Doppelte Knöpfe „Übung hinzufügen“ (Trainingstag) und „Importieren“ (Pläne) entfernt.
- RIR beim Korrigieren nur noch bei eingeschalteter RIR-Eingabe.
- Trainingsansicht in Bausteine aufgeteilt; der Verlauf wird nicht mehr bei jeder Eingabe neu geladen.

### Behoben
- Volumen je Übung zählt das Eigengewicht des Geräts jetzt genauso mit wie die Gesamtsumme.
- Linie im Körperdaten-Diagramm lief über die Beschriftung.
- Tippfehler bei der Körpergröße löschte den bisherigen Wert.

### Sicherheit
- Content-Security-Policy im fertigen Build.
- Größengrenzen für Backup-, Geräte- und Plandateien sowie Plan-Codes, Zeitlimit beim Katalogabruf.
- Android-Version kommt aus `package.json` (vorher immer 1.0). Pakete aktualisiert.

## [0.39.1] – 2026-12-26

### Behoben
- Startfehler und Abstürze zeigen eine verständliche Seite mit Sicherungsmöglichkeit.
- Feste Satzgewichte, Wiederholungsbereiche und das Ende vergessener Trainings werden richtig behandelt.
- Eigene Übungen, die später eingebaut werden, blockieren den Start nicht mehr.

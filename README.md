# SzaneGym

Offline-Gym-App für Android (Capacitor-APK) und iPhone (PWA) aus einer Codebasis. Konzept: [KONZEPT.md](KONZEPT.md) · Technische Dokumentation: [docs/DOKUMENTATION.md](docs/DOKUMENTATION.md)

## Voraussetzungen

- Node.js (≥ 22)
- Android Studio + Android SDK (für die APK)

## Befehle

| Befehl | Zweck |
|---|---|
| `npm install` | Abhängigkeiten installieren |
| `npm run dev` | Entwicklungsserver (auch im WLAN erreichbar, z. B. vom Handy) |
| `npm test` | Unit-Tests (Vitest) |
| `npm run build` | Typecheck + Produktions-Build nach `dist/` (inkl. Service Worker) |
| `npm run preview` | Produktions-Build lokal ansehen |
| `npm run icons` | App-Icons aus `public/favicon.svg` erzeugen |
| `npm run android:sync` | Build + Web-Dateien ins Android-Projekt kopieren |
| `npm run android:open` | Android-Projekt in Android Studio öffnen |

## Android-APK bauen

```powershell
npm run android:sync
cd android
.\gradlew assembleDebug
```

Die APK liegt danach unter `android/app/build/outputs/apk/debug/app-debug.apk`.
Installation aufs Pixel per USB: `adb install -r android/app/build/outputs/apk/debug/app-debug.apk` – oder in Android Studio auf „Run“.

## Projektstruktur

```
src/
├─ app/          Routing, Layout (3 Tabs), Update-Hinweis
├─ features/     Screens: training, plans, exercises, progress, settings
├─ db/           Dexie-Schema, Typen, Einstellungen, Übungs-Seed
├─ platform/     Plattform-Weiche (Android-App vs. Web-App)
├─ components/   UI-Bausteine
└─ lib/          Hilfsfunktionen (IDs, Beschriftungen)
```

## iPhone: Web-App über GitHub Pages (kostenlos)

Die Web-App wird bei jedem Push auf `main` automatisch von `.github/workflows/deploy.yml` veröffentlicht.

**Einmalig einrichten**
1. Repo auf GitHub anlegen (kostenlos muss es öffentlich sein – es enthält nur Code, keine Trainingsdaten) und pushen.
2. Im Repo: *Settings → Pages → Build and deployment → Source: „GitHub Actions“*.
3. Nach dem ersten Lauf (Reiter *Actions*) ist die App unter `https://<benutzer>.github.io/<repo>/` erreichbar.

**Auf dem iPhone installieren**
1. Link in **Safari** öffnen → Teilen → **„Zum Home-Bildschirm“**.
2. Ab jetzt über das Icon starten (Vollbild, offline).
3. Updates kommen automatisch: bei Internet lädt die App im Hintergrund nach und zeigt „Neue Version – neu laden“.

**Lokal mit Unterpfad testen:** `VITE_BASE=/szanegym/ npm run build && npm run preview` (PowerShell: `$env:VITE_BASE='/szanegym/'; npm run build`).
Die Android-App nutzt weiterhin den normalen Build (Basis-Pfad `/`).

# Vokabelfuchs

Eigenständiger Vokabeltrainer (Deutsch → Englisch), herausgelöst aus **Lesedetektivin**:
Buchseite mit Kamera oder Dateiauswahl fotografieren, Vokabeln per Vision-KI lesen und in einer
Korrekturliste übernehmen. Beim Üben erscheint nur der deutsche Begriff; die englische Übersetzung
wird mit der **Tastatur** oder **Handschrift** (Apple Pencil, anderer Stift, Maus oder Finger)
geschrieben. Die KI-Prüfung der Handschrift ist optional – danach entscheidet das Kind selbst mit
„Gewusst / Noch üben".

Alles läuft offline-first im Browser bzw. in der Android-App (IndexedDB + localStorage), es gibt
keinen Server und keine Cloud. Der einzige Netzwerkzugriff ist der optional konfigurierte
OpenAI-kompatible KI-Anbieter.

## Funktionen

- **Ohne KI startklar**: Vokabeln manuell im Lehrerbereich anlegen und sofort mit der Tastatur
  üben. Der Seiten-Scan und die Handschriftprüfung sind optionale Ergänzungen.
- **Scannen**: Foto aufnehmen oder auswählen, im Browser auf max. 2000 px verkleinern (Metadaten
  werden durch Neu-Encoding entfernt), von der KI als Vokabelpaare einlesen lassen, Korrekturliste
  prüfen, Auswahl übernehmen. `needsReview` lässt sich von der KI nicht abschalten, wenn etwas
  nicht wörtlich auf der Seite steht.
- **Üben**: Vokabeln werden nach Sets gruppiert (Vokabeln ohne Set einzeln). Pro Einheit kann
  zwischen **Tastatur** und **Handschrift** gewechselt werden; beide Antwortarten bleiben erhalten.
  Sobald alle Wörter einer Einheit beantwortet sind, werden die Lösungen angezeigt. Bei aktivierter
  Handschriftprüfung liefert ein Entscheidungsmodell zusätzlich einen Hinweis.
- **Lehrerbereich** (PIN-geschützt, Standard-PIN `1234`): Vokabeln manuell hinzufügen, Sets anlegen,
  umbenennen und auflösen, Vokabeln bearbeiten/löschen sowie die KI-Anbindung konfigurieren.
- **Einstellungen** (PIN-geschützt): Schriftgröße, Bewegungen reduzieren, PIN ändern, Lerndaten
  als JSON exportieren/wiederherstellen und Lerndaten löschen.
- **PWA**: Manifest, Service Worker und Icons für Installation auf iPad/Desktop.
- **Android-App**: Capacitor-Projekt unter `android/` mit Kamera-/Dateiauswahl, Teilen-Export der
  Sicherung und direktem nativen Netzwerk (ohne lokalen Proxy).
- **Datenschutz**: Fotos verlassen das Gerät nur für den Scan an den konfigurierten Anbieter und
  werden nie in IndexedDB gespeichert. Schlüssel liegen lokal auf dem Gerät.

## Voraussetzungen

- Node.js **22 LTS** empfohlen (unterstützt werden `^20.19.0` oder `>=22.12.0`) – für die
  Android-CLI wird Node `>=22` benötigt
- Ein moderner Browser; für PWA-Installation und Service Worker wird HTTPS benötigt
- Für die Android-App: JDK 21, Android SDK mit Plattform 36 und Build-Tools (z. B. über Android
  Studio) sowie `ANDROID_HOME` bzw. `android/local.properties`

## Schnellstart ohne KI

```bash
npm ci
npm run dev
```

Dann `http://localhost:5173` öffnen. Im Lehrerbereich (Standard-PIN `1234`) unter **Vokabeln**
Wörter anlegen und unter **Üben** mit der Tastatur trainieren. Dafür werden weder KI noch Netzwerk
noch ein Stift benötigt.

## Im lokalen Netzwerk (iPad)

```bash
npm run dev:lan
```

Der Befehl startet Vite auf allen Netzwerkschnittstellen, gibt lokale und LAN-Adressen aus und
beendet sich mit Strg+C sauber. Auf dem iPad die angezeigte `http://<LAN-IP>:5173` öffnen. Für
PWA-Installation/Service Worker braucht es HTTPS.

## Android-App

Die Android-Version ist ein Capacitor-8-Projekt im Ordner `android/`. Die Web-App wird beim Sync
nach `android/app/src/main/assets/public` kopiert und in einer WebView ausgeführt.
Veröffentlichte APKs stehen unter
[GitHub Releases](https://github.com/MrDoe/Vokabelfuchs-Android/releases).

```bash
npm run android:sync    # Web-Build + cap sync android
npm run android:build   # Debug-APK bauen
npm run android:release # signierte Release-APK bauen
npm run android:run     # auf angeschlossenem Gerät/Emulator installieren und starten
npm run android:open    # Android-Projekt in Android Studio öffnen
```

Das Debug-APK liegt danach unter `android/app/build/outputs/apk/debug/app-debug.apk` und lässt
sich mit `adb install -r android/app/build/outputs/apk/debug/app-debug.apk` installieren.

Für eine signierte Release-APK wird einmalig ein Keystore außerhalb der Versionskontrolle angelegt
und in `android/keystore.properties` referenziert (beide Dateien sind gitignored und dürfen nie
committet werden):

```properties
storeFile=keystores/vokabelfuchs-release.jks
storePassword=…
keyAlias=vokabelfuchs
keyPassword=…
```

`npm run android:release` baut dann `android/app/build/outputs/apk/release/app-release.apk`. Den
Keystore und die Passwörter sicher aufbewahren: ohne sie sind später keine App-Updates für bereits
installierte Versionen möglich.

Auf Android gilt:

- **Kein lokaler Proxy**: Die Presets **OpenCode** und **NVIDIA NIM** sprechen die Gateways direkt
  an. `CapacitorHttp` übernimmt Anfragen nativ und umgeht damit CORS; für OpenCode wird der
  System-One-Pfad automatisch auf `/inference/systemone/v1/systemone` abgebildet. Im Web bleiben die
  Presets beim Proxy unter `/opencode/v1`.
- **Eigene Schlüssel**: In der Android-App trägst du den OpenCode- bzw. NVIDIA-Schlüssel direkt im
  Anbieter ein. `.env` und `scripts/opencode-proxy.mjs` werden nur vom Browser-/LAN-Betrieb genutzt.
- **LAN-Anbieter**: `http://192.168.x.x:…` (Ollama, LM Studio) funktioniert, weil Klartextverkehr
  in `capacitor.config.ts` erlaubt ist. `localhost` zeigt auf dem Smartphone auf das Gerät selbst.
- **Kamera & Dateien**: Foto aufnehmen/auswählen nutzt die System-Kamera und den Dateiauswahl-Dialog
  über die vorhandenen Datei-Inputs. Sicherungen werden über das Android-Teilen-Menü gespeichert
  oder versendet; der Import läuft über die JSON-Dateiauswahl.
- **Systemleisten & Zurück**: `SystemBars` verwaltet Safe Areas und helle Statusleisten-Symbole.
  Die Zurück-Taste führt von anderen Bereichen zur Übungsansicht und beendet die App von dort.
- **Kein Service Worker**: In der nativen App wird kein PWA-Service-Worker registriert; die
  Web-Assets liegen ohnehin lokal im APK. Lerndaten bleiben in IndexedDB der WebView.

## KI einrichten (optional)

1. **Lehrer** öffnen (Standard-PIN `1234`) → **KI-Anbindung**.
2. Anbieter hinzufügen: jede OpenAI-kompatible Chat-Completions-API (`/chat/completions`).
   Für den Scan muss das Modell Bilder lesen können.
3. Base-URL, Modell und Schlüssel eintragen → **Verbindung testen** → **Aktivieren**.
4. Die Handschriftprüfung nutzt denselben Anbieter über `<baseURL>/systemone`
   (System-One-Entscheidung, Modell `jev-1.13-free`). Sie ist pro Anbieter optional und muss
   unterstützt werden; ohne sie werden die Lösungen trotzdem angezeigt.

### Optionaler OpenCode-Proxy

Der Preset **OpenCode** nutzt einen allgemeinen, konfigurierbaren Proxy unter
`<eigene Origin>/opencode/v1`. Derselbe Proxy kann auch für Anbieter ohne CORS-Unterstützung
(z. B. **NVIDIA NIM**, `https://integrate.api.nvidia.com/v1`) genutzt werden: in `.env`
`OPENCODE_API_KEY` und `OPENCODE_BASE=https://integrate.api.nvidia.com/v1` setzen,
`npm run dev:lan` starten und im Lehrerbereich den Preset **NVIDIA (lokaler Proxy)**
wählen. Hinweis: der Proxy hat nur einen Upstream – OpenCode und NVIDIA können nicht
gleichzeitig genutzt werden. Standard-Upstream ist der allgemeine OpenCode-Console-Endpunkt
`https://opencode.ai/inference/openai/v1`, der mit Console- und Go-Schlüsseln funktioniert und
freie Modelle wie `hy4-flash-free` sowie `/systemone` anbietet. Mit `OPENCODE_BASE` lässt sich ein
anderer Gateway setzen (z. B. `https://opencode.ai/inference/go/openai/v1`); wähle dann ein Modell
aus der beim Verbindungstest geladenen Liste.

```bash
cp .env.example .env
# OPENCODE_API_KEY in .env eintragen
npm run dev:lan
```

`dev:lan` startet den Proxy automatisch, sobald `OPENCODE_API_KEY` gesetzt ist. Der Proxy lauscht
standardmäßig nur auf `127.0.0.1:8081`; Vite bzw. in Produktion ein Reverse Proxy leitet `/opencode`
dorthin weiter. Alle Proxy-Einstellungen stehen in `.env.example`. Ohne Schlüssel startet die App
normal weiter, nur der OpenCode-Preset bleibt dann unerreichbar.

Für Produktion muss der Reverse Proxy `/opencode/*` auf den lokalen Proxy weiterleiten.

### Freie Vision-Presets

Für den Seiten-Scan gibt es Presets mit kostenlosen, bildfähigen Modellen:

- **Cloudflare Workers AI** (`@cf/google/gemma-4-26b-a4b-it`): 10.000 Neurons/Tag kostenlos.
  In der Android-App die `ACCOUNT_ID` in der Base-URL ersetzen und einen Cloudflare-API-Token mit
  `Workers AI – Read/Edit` eintragen. Im Browser läuft der Preset über den lokalen Proxy:
  `OPENCODE_BASE=https://api.cloudflare.com/client/v4/accounts/<ACCOUNT_ID>/ai/v1` und
  `OPENCODE_API_KEY=<Cloudflare-Token>` in `.env` setzen.
- **OpenRouter** (`google/gemma-4-26b-a4b-it:free`): 50 Requests/Tag, mit mindestens 10 $ Credits
  1.000 Requests/Tag. Free-Modelle gegebenenfalls in den OpenRouter-Datenschutzeinstellungen
  freischalten.
- **Google Gemini** (`gemini-3.5-flash-lite`): OpenAI-kompatibler Endpunkt
  `https://generativelanguage.googleapis.com/v1beta/openai`, API-Key aus Google AI Studio. Das
  kostenlose Kontingent ist modellabhängig; Inhalte des Free Tiers nutzt Google laut eigenen
  Angaben zur Produktverbesserung.

Der Verbindungstest nutzt bei Anbietern ohne `/models`-Endpunkt eine kleine Chat-Anfrage statt
nur die Modellliste zu prüfen.

## Befehle

```bash
npm run dev           # Entwicklungsserver
npm run dev:lan       # Entwicklungsserver im LAN, optional mit OpenCode-Proxy
npm run build         # Typecheck + Produktionsbuild
npm run preview       # Produktionsbuild lokal ausliefern
npm run proxy:opencode # OpenCode-Proxy einzeln starten
npm test              # Vitest
npm run lint          # ESLint
npm run typecheck     # tsc --noEmit
npm run check         # Typecheck + Lint + Tests
npm run android:sync  # Web-Build + Capacitor-Sync
npm run android:build # Debug-APK bauen
npm run android:release # Signierte Release-APK bauen
npm run android:run   # Android-App auf Gerät/Emulator starten
npm run android:open  # Android-Projekt in Android Studio öffnen
```

## Technik

| Baustein | Verwendung |
| --- | --- |
| Vite 8 + React 19 + TypeScript 6 | Build und UI |
| Tailwind CSS 4 | Design-Tokens und Utilities |
| Zustand 5 | Einstellungen (localStorage) |
| Dexie 4 (IndexedDB) | Vokabeln, getippte/handschriftliche Antworten, KI-Anbieter |
| Zod 4 | Validierung der KI-Antworten |
| vite-plugin-pwa | Manifest und Service Worker |
| Capacitor 8 (`core`, `android`, `app`, `filesystem`, `share`) | Android-App, Zurück-Taste, Backup-Teilen, natives HTTP |
| Vitest | Tests |

### Daten und Zuverlässigkeit

- Vokabeln, Lernfortschritt, getippte Antworten und Handschrift bleiben lokal in IndexedDB und
  lassen sich in den Einstellungen als JSON sichern und wiederherstellen (ohne KI-Schlüssel, PIN oder
  Darstellungseinstellungen).
- Beim erneuten Scannen bereits vorhandener Vokabeln bleiben Fortschritt und Set-Zuordnung erhalten.
- KI ist nie Voraussetzung für die Tastaturübung. Fällt die Prüfung aus, werden die Lösungen
  trotzdem angezeigt und können erneut geprüft werden.
- Bestehende Installationen mit Handschrift werden beim Upgrade auf Handschrift-Modus migriert;
  neue Installationen starten mit Tastatur.

### Projektstruktur

```
android/            Capacitor-Android-Projekt (Icons, Splash, Manifest, Ressourcen)
capacitor.config.ts App-ID, WebDir, CapacitorHttp, SystemBars, Cleartext
scripts/            OpenCode-Proxy, LAN-Start, Android-Gradle-Wrapper und .env-Lader
src/
  components/       AppShell, Fehlergrenze, PIN-Gate, UI-Primitives
  features/
    ai/              Client, HTTP-Timeout, Provider-Presets, Entscheidungsdienst, JSON-Extraktion, OpenCode-Migration
    backup/          Sicherung erstellen/prüfen, Browser-Download und natives Teilen
    pencil/          Handschrift-Canvas (GapInk) und Zeichenlogik
    settings/        Zustand-Store und Lehrer-Sitzung
    vocab/           Scan, Schema, Prompt, Sets, Repository, Prüfung, Tastatur-/Tintenfeld
  lib/               Typen, Dexie, Router, Hooks, Textlogik, natives Back-Button-Setup, cx
  screens/           Vokabeltrainer, Einstellungen, Lehrerbereich
```

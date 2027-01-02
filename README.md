# DSA Heldenerschaffung — Charaktererschaffungstool

Ein Webtool zur Charaktererschaffung für **Das Schwarze Auge (DSA)**, dem deutschen Pen-&-Paper-Rollenspiel. Erstellt mit Vite.js, React, TypeScript und TailwindCSS.

## Features

- **Erfahrungsgrad wählen**: Unerfahren bis Legendär, mit korrekten AP- und Maximalwerten
- **Spezies wählen**: 10 Spezies (Mensch, Elf, Zwerg, etc.) mit AP-Kosten und geänderten Eigenschafts-Höchstwerten
- **Kultur wählen**: Kulturen gefiltert nach Spezies-Zugehörigkeit
- **Profession wählen**: Kämpfer, Profane, Zauberer, Geweihte mit Spezies-/Kultur-Einschränkungen
- **Eigenschaften verteilen**: MU, KL, IN, CH, FF, GE, KO, KK mit automatischer AP-Berechnung
- **AP-Bilanz**: Echtzeit-Anzeige der verbrauchten und verbleibenden Abenteuerpunkte
- **Export/Import**: Charaktere als JSON speichern und laden

## Voraussetzungen

- **Node.js** >= 18.x
- **npm** >= 9.x

## Installation & Start auf WSL Ubuntu

Alle `npm`-Befehle im Ubuntu-Terminal ausführen, nicht unter Windows: `node_modules` enthält plattformabhängige Programme (Rollup, esbuild), die nur auf dem System laufen, auf dem sie installiert wurden.

### 1. Laufwerksrechte prüfen

Nur nötig, wenn das Projekt auf dem Windows-Laufwerk liegt (`/mnt/c/...`):

```bash
id -u
mount | grep ' /mnt/c '
```

Die `uid=` in der Ausgabe von `mount` muss der Zahl aus `id -u` entsprechen (meist 1000). Steht dort `uid=0`, scheitern `npm ci` und `npm run build` mit `EPERM: operation not permitted`. Das kann bei einer frisch eingerichteten WSL vorkommen. Dann:

1. WSL in der **PowerShell** neu starten (schließt alle offenen WSL-Fenster), Ubuntu wieder öffnen und erneut prüfen:

   ```powershell
   wsl --shutdown
   ```

2. Steht dort weiterhin `uid=0`, in Ubuntu `sudo nano /etc/wsl.conf` öffnen, Folgendes ergänzen (Werte aus `id -u` und `id -g`) und Schritt 1 wiederholen:

   ```ini
   [automount]
   options = "uid=1000,gid=1000,metadata"
   ```

### 2. Node.js installieren (falls nicht vorhanden)

```bash
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs
```

`which node npm` muss Pfade unter `/usr/bin` zeigen, nicht unter `/mnt/c`.

### 3. Projekt installieren und starten

```bash
cd /pfad/zu/dsa-cc
npm ci        # installiert genau die Versionen aus package-lock.json
npm run dev   # Entwicklungsserver mit Hot Reload
```

Der Entwicklungsserver startet auf `http://localhost:5173` und unterstützt Hot Module Replacement (HMR) — Änderungen werden sofort im Browser angezeigt.

### Häufige Fehler

| Meldung | Lösung |
|---|---|
| `Cannot find module @rollup/rollup-linux-x64-gnu` | `node_modules` stammt von einem anderen System: `rm -rf node_modules && npm ci`. `package-lock.json` nicht löschen; sie enthält die Pakete für alle Plattformen. |
| `EPERM: operation not permitted` (`chmod`, `copyfile`) | Laufwerksrechte prüfen, siehe Schritt 1. |
| `vite: not found`, `tsc: not found` | Installation fehlt oder wurde abgebrochen: `npm ci` ausführen. |

## Build für Produktion

```bash
npm run build
npm run preview
```

## Technologien

- **Vite.js** — Build-Tool mit extrem schnellem HMR
- **React 18** — UI-Framework
- **TypeScript** — Typsicherheit
- **TailwindCSS 3** — Utility-First CSS Framework
- **Zustand** — Minimalistischer State-Manager
- **Google Fonts** — Cinzel, Cinzel Decorative, MedievalSharp, Lora

## DSA-Regelreferenz

Die implementierten Regeln basieren auf dem DSA-Regelwiki:
- https://dsa.ulisses-regelwiki.de/Heldenerschaffung.html
- https://dsa.ulisses-regelwiki.de/Erfahrung.html

## Projektstruktur

```
dsa-cc/
├── public/
│   └── vite.svg
├── src/
│   ├── components/
│   │   ├── APCostSummary.tsx
│   │   ├── CultureSelector.tsx
│   │   ├── ErfahrungsgradSelector.tsx
│   │   ├── ProfessionSelector.tsx
│   │   ├── PropertyEditor.tsx
│   │   └── SpeciesSelector.tsx
│   ├── data/
│   │   ├── cultures.ts
│   │   ├── erfahrungsgrade.ts
│   │   ├── professions.ts
│   │   └── species.ts
│   ├── store/
│   │   └── characterStore.ts
│   ├── types/
│   │   └── character.ts
│   ├── utils/
│   │   └── apCalculator.ts
│   ├── App.tsx
│   ├── index.css
│   ├── main.tsx
│   └── vite-env.d.ts
├── index.html
├── package.json
├── postcss.config.js
├── tailwind.config.js
├── tsconfig.json
└── vite.config.ts
```

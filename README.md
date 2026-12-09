# Schemaplaneraren

Grundschema för vård och omsorg, direkt i webbläsaren.

Allt sparas lokalt i webbläsaren (`localStorage`) — inget skickas till någon server.

## Stack

- **Vite + React + TypeScript**
- **Tailwind CSS v4 + shadcn/ui**
- **oxlint** för snabb linting
- **Ren JS-schemamotor** (`src/engine/`) som körs i parallella Web Workers (`src/engine/worker.js`)
- **Inbyggd PDF- och Excel-export** (`src/export/pdf.js`, `src/export/xlsx.js`)

## Kom igång lokalt

```bash
npm install
npm run dev
```

Öppna URL:en som Vite visar (normalt `http://localhost:5173`).

## Skript

```bash
npm run dev          # Starta lokal utvecklingsserver
npm run build        # Bygg produktionspaket till dist/
npm run preview      # Förhandsgranska produktionsbygget lokalt
npm run typecheck    # TypeScript-kontroll
npm run lint         # Linta med oxlint
npm run test:engine  # Snabb motortest (alla scenarier, hårda regler)
npm run test:gated   # Motortest med kvalitetsgränser
npm run test:fair    # Rättvisemätning
npm run test:ui      # End-to-end UI-test i headless Chrome (kräver npm run build)
```

## Mappstruktur

```
src/
  engine/       # Schemamotor (constants, model, fairness, dp, search, timing, solver, worker)
  export/       # PDF-generator (A4 liggande) och OOXML Excel-skrivare
  components/   # React-vyer + shadcn/ui-komponenter i components/ui/
  hooks/        # Applikationstillstånd och Web Worker-orkestrering
  lib/          # Hjälpfunktioner och Worker-pool
tests/
  run.js        # Scenariotester för motorn
  fair.js       # Rättvisemätning
  ui.js         # Headless Chrome UI-test mot dist/
```

## Publicering

Varje push till `main` kör typecheck, lint, bygge, motor-, rättvise- och UI-tester och publicerar `dist/` till GitHub Pages via [.github/workflows/pages.yml](.github/workflows/pages.yml).

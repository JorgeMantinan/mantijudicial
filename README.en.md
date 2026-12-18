# MantiJudicial

> 🇬🇧 English · 🇪🇸 [Español](README.md)

[![CI](https://github.com/JorgeMantinan/mantijudicial/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/JorgeMantinan/mantijudicial/actions/workflows/ci.yml)

TypeScript pipeline for analysing Spanish Supreme Court case law and BOE legislation, plus a Next.js web app for law firms: browsing AI-enriched cases, reports, alerts, topics, case law evolution and draft legal briefs. All UI text is in Spanish.

## Features

- CLI pipeline for extracting and analysing judgments in PDF (`hygiene`, `extract`, `metadata`, `enrich`, `match`, `patterns`, `search`, `vias`, `ingest`, `seed`, `eval`, `supplement`, `compare`, `escrito`)
- Processing of BOE legislation (`laws`) and linking it to case law
- AI enrichment compatible with OpenAI (`AI_API_KEY`) or local `opencode` provider as an alternative
- Next.js web app with search, cases, laws, reports, alerts, topics, evolution, review and legal brief draft generation
- Search with result types (cases, court phrases, **candidate phrases**, BOE articles) and **sortable tables** throughout the site
- Export to **`.docx`** of the drafts (record card, dossier and printable) and of the comparative report, plus CSV, JSON and printing to PDF
- **Per-page timing metrics** on `/eval` with persisted history (`data/rendimiento.json`)
- Own identity with **MFA (TOTP)**, attempt limit, permissions per firm and full audit trail
- Permissions per firm and role with a deny-by-default model (`pipeline/lib/authorization.ts`)
- Printable views (browser PDF) of cases, dossier, comparison, alerts and topics
- Unit tests with Vitest covering the pipeline and the web's lib

## Stack

| Layer | Technology |
|---|---|
| Pipeline | TypeScript + tsx (CLI), Zod, pdfjs-dist |
| Web | Next.js 16 (App Router), React 19, TypeScript |
| Data | On-disk corpus (`cases/`, `laws/`, `data/`) read by `apps/web/lib/dataset.ts` |
| AI | OpenAI-compatible HTTP provider or `opencode` binary (`pipeline/lib/ai_provider.ts`) |
| Workspace | pnpm workspaces (`apps/*`) |
| Testing | Vitest |
| CI | GitHub Actions (`.github/workflows/ci.yml`) |
| Deployment | Render Blueprint (`render.yaml`) with a persistent disk |

## Structure

```
mantijudicial/
├── pipeline/              CLIs de análisis (01_hygiene … 15_escrito) + lib/ (módulos y tests)
├── apps/
│   └── web/               Next.js: app router, lib/dataset.ts, componentes
├── cases/                 Corpus de sentencias (fuera de git)
├── laws/                  Legislación BOE (fuera de git)
├── data/                  Identidad y datos operativos (fuera de git)
├── docs/                  Documentación de diseño (00_README.md es el índice)
├── scripts/               Utilidades: push-data, render-bootstrap, corpus de juguete, backups,
│                          túnel (`tunel.ps1`), demo sintética (`demo.ps1`) y código MFA (`totp-code.mjs`)
├── supabase/              schema.sql de identidad (pendiente de activar)
├── GUIA_DESCARGA_CASOS_CIVIL.md   Guía de trabajo diario: descarga manual de casos civiles del CENDOJ
└── render.yaml            Blueprint de despliegue en Render
```

## Data and data repository

This repository contains **only code** (`main`). The data does not travel through here:

- The judgment corpus (`cases/`), the legislation (`laws/`) and `data/` are in `.gitignore`.
- The data lives in the `data` branch of the private repo [`JorgeMantinan/mantijudicial-data`](https://github.com/JorgeMantinan/mantijudicial-data). Only the `scripts/push-data.ps1` script writes to that repo (push with `--force`).
- The local identity (`data/identity.json`, with users, hashes and MFA) and sessions are never versioned in `main`.
- The `MANTIJUDICIAL_ROOT` variable changes the corpus root (used by `apps/web/lib/dataset.ts` and `pipeline/lib/paths.ts`); it doesn't need to be defined locally.

## Requirements

- Node.js 22+ (Node 24 is used locally and in CI)
  - Note: `package.json` still declares `engines.node >= 20` (legacy); this README and the CI (Node 24) require 22+, so always use Node 22 or higher
- pnpm 11 (CI pins 11.8 so the version doesn't float)
- Data corpus (judgments and laws) available on disk, either by cloning `mantijudicial-data` or by generating a toy corpus: `node scripts/crear-corpus-juguete.mjs <directorio>`
- Optional: `AI_API_KEY` (OpenAI-compatible) for enrichment; without it `opencode` is used

## Getting started

```bash
pnpm install
pnpm web                   # next dev en :3000
```

Pipeline (from the root, `tsx`):

```bash
pnpm hygiene | extract | metadata | enrich | laws | match | patterns | search | vias | ingest | seed | eval | supplement | compare | escrito
pnpm audit:failed          # lista casos con extracción fallida
```

Concrete examples:

```bash
pnpm eval -- --show
pnpm compare -- --a=case_000034
pnpm escrito -- --a=case_000034 --tipo=RECURSO_CASACION
pnpm ingest -- --file=X.pdf --skip-enrich   # subir caso sin gastar en IA
```

Production build:

```bash
pnpm exec next build       # o pnpm --dir apps/web build
pnpm web:start
```

Local utilities (PowerShell):

```powershell
pnpm mfa                           # código TOTP de admin para entrar en local
powershell -File scripts\tunel.ps1 # web + túnel público temporal (URL nueva cada vez)
powershell -File scripts\demo.ps1  # demo con corpus SINTÉTICO para enseñar sin exponer datos
```

## Tests

54 test files in total: **41 in `pipeline/lib/`** and **13 in `apps/web/lib/`** (373 tests: 312 from the pipeline + 61 from the web).

```bash
pnpm typecheck             # tsc --noEmit (solo pipeline/; la web: pnpm --dir apps/web exec tsc --noEmit)
pnpm test                  # vitest: pipeline/lib/*.test.ts + apps/web/lib/*.test.ts (los 54 ficheros)
pnpm exec vitest run apps/web/lib   # SOLO los tests de la web (13 ficheros, 61 tests)
pnpm exec next build       # build de la web (incluye su typecheck)
```

CI (`.github/workflows/ci.yml`, push and PR to `main`): pipeline typecheck, `apps/web` typecheck, tests and the web build with a temporary toy corpus (`scripts/crear-corpus-juguete.mjs` + `MANTIJUDICIAL_ROOT`).

## Environment variables

There is no `.env.example`; the documented variables are:

| Variable | Description |
|---|---|
| `MANTIJUDICIAL_ROOT` | Corpus root (optional locally; on Render it points to the persistent disk) |
| `AI_PROVIDER` | `http` (OpenAI-compatible endpoint) or `opencode` (local binary) |
| `AI_API_KEY` | Key of the OpenAI-compatible AI provider |
| `AI_BASE_URL` | Optional endpoint (e.g. `https://api.openai.com/v1`, OpenRouter, DeepSeek) |
| `AI_MODEL` | Optional model (e.g. `gpt-4o-mini`, `deepseek-chat`) |

Indicative AI costs: enriching a case ≈ $0.012; comparing ≈ $0.003; legal brief draft ≈ $0.002.

## Deployment

- Prepared for Render (`render.yaml`): web service with a 5 GB persistent disk; the bootstrap (`scripts/render-bootstrap.sh`) copies the data from `mantijudicial-data` to the disk on the first run.
- **Not deployed yet.**
- Vercel: do not use (project decision).

## Status

- Under active development; the pipeline and the web compile and pass tests.
- Identity today in `data/identity.json` on disk: Supabase (SQL + RLS) is pending on quota; `supabase/schema.sql` is already ready.
- Semantic search with embeddings: blocked (the provider doesn't supply them).
- Uploading cases through the web always enriches with AI (≈ $0.012/case); to upload without spending, use the CLI with `--skip-enrich`.
- **Remote access**: private **Tailscale** network (recommended) or a temporary tunnel with `scripts/tunel.ps1`; to show the platform to third parties, `scripts/demo.ps1` with a synthetic corpus.
- **Cloud options** compared in `docs/14_MIGRACION_AWS.md`: Amplify can't run the app as it stands (disk, uploads, long-running jobs and identity).

# AGENTS.md

Instructions for coding agents (including Codex) working in the AloSic repository.

## What this is

AloSic is a local-first web app: a Vite + React + TypeScript UI and a small Node/Express server. Users upload exam papers, practice online, keep a wrong-question book, score essays, attach listening audio, and optionally generate similar papers with an OpenAI-compatible model. The user supplies their own API key in the Settings page.

## Commands

Run from the repository root, with Node.js 20+:

- `npm install`
- `npm run dev` — API at http://127.0.0.1:8787, UI at http://127.0.0.1:5173 (Vite proxies `/api`)
- `npm test` — Vitest unit tests for parsing and grading
- `npm run typecheck`
- `npm run build` then `npm start` — production-style: server also serves `web/dist`

## Layout

- `shared/` — types, exam text parser, objective grading, AI prompt builders (tested)
- `server/` — Express API, file extraction (mammoth, pdfjs-dist, tesseract.js), AI proxy, JSON store
- `web/` — Vite React UI, Chinese copy, black-and-white, mobile-first
- `samples/` — tiny synthetic fixtures only; never commit real student exam files
- `docs/` — README screenshots

## Data and secrets

- API keys and user data live in the OS user data directory (`server/paths.ts`), or `ALOSIC_DATA_DIR` if set. Never write secrets into the repo, `.env`, fixtures, tests, logs, README, or git history.
- Do not ask anyone to paste an API key into chat. The Settings UI is the only place a key should be entered.
- `GET /api/settings` must not return the full key (only `hasKey` and a short hint).
- The server proxies model calls so the browser does not have to fight CORS. Do not move the key into frontend source or commit it to localStorage samples.
- Do not weaken this local-only storage model (no default cloud sync, no telemetry that uploads papers or keys).

## Product rules

- UI language is Chinese, with short English labels where they already exist. Keep the interface black and white, typographic, and usable on a phone.
- Essay scoring must stay honest: it is AI-assisted practice feedback, not an official CET / gaokao / exam-board score. Do not claim official alignment you cannot verify.
- Similar papers must be labeled as AI-generated.
- Objective grading lives in `shared/grade.ts`. Prefer extending tests when you change it.
- If OCR quality is limited, document the limit rather than pretending it is perfect.

## Style

- Keep the first-version spirit: shippable features, not a large unfinished framework.
- Prefer small, readable TypeScript modules over new dependencies.
- Do not add real exam papers from students or teachers as fixtures.


## Native apps

The UI is a standalone Vite + React client (IndexedDB, in-browser PDF/DOCX/OCR, direct OpenAI-compatible calls). Capacitor wraps the same UI for Android. The local Express server in `server/` is optional legacy for development; the packaged app does not need it, and a phone must not depend on a computer running Node.

- `npm run dev` — Vite only, http://127.0.0.1:5173
- `npm test`
- `npm run build` then `npx cap sync android`
- `npm run build:apk` — release APK (requires Android SDK, JDK, and a local `android/keystore.properties` that is gitignored)

Never commit `android/keystore.properties`, `*.jks`, `*.keystore`, or `android/local.properties`. Use `android/keystore.properties.example` (empty placeholders only). API keys live in the device IndexedDB (or, for the old server path, the OS user data dir), never in the repo.

The Android application id is `app.alosic`. The launcher icon is a calligraphic α on a white background (EB Garamond italic), as adaptive + legacy mipmaps.

Windows installers are not produced on Linux in this repo yet; do not advertise a `.exe` download until a Release asset actually exists.

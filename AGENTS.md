# AGENTS.md

Instructions for coding agents (including Codex) working in the AloSic repository.

## What this is

AloSic is a local-first exploratory learning app. The user pastes their own OpenAI-compatible API key in Settings, then creates many「学习枢纽」(hubs) from a topic. The app retrieves public sources (Baidu Baike and Youdao first; Wikipedia / Wikidata when reachable), asks the model to organize an easy-to-hard curriculum, and guides the learner one step at a time. It also writes progress-based practice exams, stores notes from selected sentences, and has a dedicated 解答问题 (Ask) area scoped to a chosen hub.

The name, black-and-white typographic UI, and white calligraphic-α icon stay the same. This is no longer a question-bank / paper-upload product; do not bring that UI back as the main information architecture.

## Commands

Run from the repository root, with Node.js 20+:

- `npm install`
- `npm run dev` — Vite UI at http://127.0.0.1:5173
- `npm test` — Vitest (curriculum parse, progress, grading, plus leftover shared parsers)
- `npm run build` — Vite production build to `web/dist`
- `npm run build:apk` — signed Android APK (SDK, JDK, gitignored `android/keystore.properties`)
- `npm run build:win` — Windows x64 zip + NSIS installer (Electron)

The Express server in `server/` is unused legacy. Packaged apps must not require it, and a phone must not depend on a computer running Node.

## Layout

- `shared/learn.ts` — hub / module / note / exam types, curriculum parse, source binding, progress, objective grading (tested)
- `web/src/core/` — IndexedDB, settings, HTTP (Electron main-process / Capacitor `fetch`), retrieval (Baidu Baike, Youdao, Wikipedia/Wikidata fallback), hub builder, exams, notes, ask
- `web/src/pages/` — Hubs, lesson, Exams, Notes, Ask (解答问题), Settings
- `web/src/components/NoteTools.tsx` — small floating notes dock; save the current text selection
- `electron/` — desktop shell, `alosic://` protocol, CORS-free `alosicNative.fetch`
- `android/` — Capacitor wrapper, `app.alosic`, CapacitorHttp enabled
- `docs/` — screenshots and brand assets
- `samples/` — fixtures only; never commit secrets or personal data

## Data and secrets

- API keys and user data live in IndexedDB (`alosic`) on the device. Never write secrets into the repo, `.env`, fixtures, tests, logs, README, or git history.
- Do not ask anyone to paste an API key into chat. The Settings UI is the only place a key should be entered. The page may show `已保存 · 末四位`, never the full key.
- Desktop AI and retrieval requests go through the Electron main process. Android uses CapacitorHttp / `fetch` so calls are not blocked by WebView CORS.
- Do not add a required custom server or a second API key for search. Retrieval must use public sources the packaged app can fetch itself.
- Do not invent citations. Only attach source titles and URLs that were actually retrieved. Prefer sources typically reachable in mainland China without a second API key (currently Baidu Baike lemma card and Youdao dictionary). Keep Wikipedia/Wikidata as a short-timeout fallback. If a source cannot be reached, skip it quickly and say so; still allow a model-built path.
- Never commit `android/keystore.properties`, `*.jks`, `*.keystore`, or `android/local.properties`. Use `android/keystore.properties.example` (empty placeholders only).

## Product rules

- UI language is Chinese, with short English labels where they already exist. Keep the interface black and white, typographic, and usable on a phone.
- Guide one lesson at a time. A small check unlocks the next step. Users can review earlier unlocked steps. 「精通」is in-app practice, not a credential.
- Exams are written from the hub's covered / unlocked material and weak points. Auto-grade objective items; the model may comment on short answers. Label scores as practice, not official.
- Notes: during lessons and Ask answers, keep a small FAB (do not cover the lesson when collapsed). On Android, long-press to use native text selection, then save the selection. On Windows, select text and save. Notes are organized by hub and can be edited or deleted.
- 解答问题 is required: a dedicated nav item and page. The user first chooses a 学习枢纽, then asks questions. Answers must stay in that hub's topic, curriculum, progress, and notes. Users can save a sentence from an answer into that hub's notes the same way.
- Do not advertise an APK, `.exe`, or zip download until that file is a real GitHub Release asset and the URL has been verified (PE `MZ` for executables; APK verifies with aapt/apksigner). Prefer a new Release over deleting older tags.

## Style

- Keep the first-version spirit: shippable features, not a large unfinished framework.
- Prefer small, readable TypeScript modules over new dependencies.
- Do not add personal learning records or API keys as fixtures.

## Native packaging

- Android application id is `app.alosic`, minSdk 26. Launcher / window icon is a calligraphic α on a white background (EB Garamond italic).
- `npm run build:win` stages a minimal app dir so production Node dependencies are not packed, stamps the icon with 64-bit `rcedit` under Wine, then builds the installer with host `makensis`. Do not rely on 32-bit Wine / `rcedit-ia32`.

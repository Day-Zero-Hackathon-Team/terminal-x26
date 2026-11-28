# apps/web: Halo web app

Vite + React + TypeScript + Tailwind + React Router. A multi-page web app: desktop first, and it works on a phone too (the voice rail becomes a bottom sheet).

```bash
npm install
```

```bash
npm run dev        # http://localhost:5173
```

```bash
npm run mock       # optional: a stand-in server on :8787 (see below)
```

## Pages

| Path | Page | Driven by (BUILD_PLAN §5) |
|---|---|---|
| `/` | Landing hero for the video | — |
| `/add` | **Add your papers**: Photo tab (phone camera, 1–10 pages, shrunk to 1800 px, thumbnails "Page N", per-page rescan) · Text tab (`--- page 2 ---` for a new page, sample picker) · **Make it plain** · status pills (AI, the 3 DBs seeding/ready, photo reading) | `GET /api/status`, `GET /api/samples`, `POST /api/jobs` |
| `/working` | **Working on it**: Scan → Extract → Lookup → Simplify → Safety checker (waiting / running / done / failed, "revision N") and the agent activity feed. Goes to the summary on `discharge.ready` | `job.step`, `job.message`, `job.rescan`, `discharge.ready` |
| `/summary` | **Your summary**: safety banner (passed / partial with fallbacks) + reading grade · **Read aloud / Stop** (highlights the current bullet and word) · the 4 sections, each bullet with "Where does this come from?" (paper line, FDA label, term meaning, hospital record) · fallback cards with "Ask your care team" · questions for your doctor | record, `ui.readAloud`, `ui.highlight` |
| `/home` | **Home**: ask bar · up next + countdown · doses-taken ring · shortcuts · schedule grid (tap to log) | `/api/schedule/today`, `POST /api/doses`, `dose.logged` |
| `/medicines` | **Medicines**: New / Changed / Same / Stopped, the **Compared with your hospital record** table (record-only medicines included), dose-conflict flag | record, `ui.highlight` (rows glow) |
| `/ask` | **Ask**: the question, the answer, and your papers with the source line glowing. Not covered → "Your papers don't say. Please ask your care team." | `POST /api/ask`, `voice.event` |
| `/help` | **Get help**: each warning sign grouped by who to contact (911 / ER / your doctor), one-tap call, source toggle | record, `ui.readAloud` "warnings" |

**On every app page:** the **voice rail** (right edge on desktop, bottom sheet on phone) with live `voice.event`s (question → answer → source chips, "Listening through VoiceOS"), and a **Papers** side panel whose lines glow on `ui.highlight`. `ui.navigate` moves between pages (`summary`, `meds` → `/medicines`, `today` → `/home`, `sheet` → `/ask`).

## Server, fallbacks and testing

- **Production:** same origin (Railway serves `apps/web/dist`). **Dev:** `VITE_SERVER_URL`, default `http://localhost:8787`.
- **Older server shape:** `src/lib/normalize.ts` also accepts the pre-§5 record (`diagnoses`, `homeCare`, `warningSigns`) and events (`discharge.progress`, `ui.navigate: "schedule"`), and falls back from `/api/jobs` to `POST /api/discharge`. So the app works against `feat/server-skeleton` today and the full pipeline later.
- **Server offline:** the header says "Sample data" and the app uses `src/fixtures/record.json` (§5 shape, synthetic heart-failure sheet). Add `?partial=1` to see the partial-safety-check / fallback state.
- **`npm run mock`** (`dev/mock-server.mjs`): a dev-only stand-in that speaks §5.2/§5.3. It runs a fake job with a critique and a revision, logs doses, answers `/api/ask` from the lines, and accepts `POST /api/voice-event` (so `apps/mcp` can point at it). `POST /dev/emit {event}` broadcasts any WsEvent. `MOCK_RESCAN=1`, `MOCK_SEEDING=1` and `MOCK_EMPTY=1` show those states. Never deploy it.
- **`?demo=1`:** scripted rehearsal playback, labelled "Demo playback (not live)". Never record the video in this mode.

## Design and accessibility

- HALO palette only (`tailwind.config.js`). No red or green: warnings, conflicts and stopped medicines use Ink / Halo Lime plus an icon and words.
- Instrument Serif (display), Geist Sans (UI), Atkinson Hyperlegible (patient-facing text), bundled with `@fontsource`.
- Text size Normal / Large / Larger / Largest (100–200 %), everything in `rem`, and layouts respond to their own width (container queries). Tested with no horizontal scroll at 200 % and on a 390 px phone.
- 44 px+ touch targets, skip link, focus moves to the page on navigation, visible focus rings, `aria-live` for new answers and job progress, `prefers-reduced-motion`. Browser speech for read-aloud (no key). Every page passes axe with no serious or critical issues.
- Footer: "Prototype, not medical advice. Follow your care team."

Contract types are mirrored in `src/types.ts`. Switch to `packages/shared/types.ts` once it matches §5.

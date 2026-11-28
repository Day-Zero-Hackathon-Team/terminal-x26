# apps/web: Halo web app

Vite + React + TypeScript + Tailwind. Desktop-first web app (works down to tablet and phone widths).

```bash
npm install
```

```bash
npm run dev        # http://localhost:5173
```

- Talks to `apps/server` at `VITE_SERVER_URL` (default `http://localhost:8787`): HTTP for `GET/POST /api/discharge`, `/api/samples`, `/api/doses`, and the WebSocket at `/ws` for live events.
- **Server not running?** The app says "Server offline · sample data" and uses `src/fixtures/record.dev.json` (the same synthetic sheet as `apps/mcp`), so the UI can be built and shown without the backend.
- **`?demo=1`** plays a scripted set of voice events for rehearsal. The header says "Demo playback (not live)". Never record the submission video in this mode.

## Views

| View | What it shows | Driven by |
|---|---|---|
| Load | Sample picker, paste box, photo picker (experimental), "Load my papers" | `POST /api/discharge` |
| Progress | Reading → finding what matters → checking | `discharge.progress`, `discharge.ready` |
| Summary | When to get help (top), why you were there, medicines (conflict first), at home, follow-ups, questions. Every item has "Where does this come from?" | record + `ui.highlight` (cited items glow) |
| Today | Next-dose countdown, doses-taken ring, schedule grid; tap a medicine to log it | `dose.logged`, `POST /api/doses` |
| Original sheet (side panel) | The numbered lines; cited lines glow and scroll into view | `ui.highlight`, `voice.event` sources |
| Voice rail (always on the right) | Live feed of VoiceOS questions → answers → source chips, "Listening through VoiceOS" pill | `voice.event` |

`ui.navigate` maps `summary` → Summary, `meds` → Summary scrolled to medicines, `schedule` → Today, `sheet` → opens the sheet.

## Design and accessibility

- HALO palette only (`tailwind.config.js`): sky blues, Ink, Lime, Paper. Warnings and dose conflicts use Ink/Lime **plus an icon and words**, never colour alone.
- Instrument Serif (display), Geist Sans (UI), Atkinson Hyperlegible (patient-facing body copy); bundled via `@fontsource`, no network needed at demo time.
- Text size 100 / 125 / 150% (header), everything in `rem`, layouts respond to their own width (container queries).
- 44px+ touch targets, visible focus ring, skip link, `aria-live` for new voice answers, read-aloud buttons (browser speech), `prefers-reduced-motion` turns off all animation.
- Footer disclaimer: "Prototype, not medical advice. Follow your care team."

Contract types are mirrored in `src/types.ts` (BUILD_PLAN.md §4.1, §4.3). Switch to `packages/shared/types.ts` when it lands.

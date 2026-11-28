# Halo

**Team Day Zero · CANtutor Terminal X26 · Sat Nov 28 2026 · TMU Engineering Building**

**Your discharge papers, spoken plainly.** Discharge papers are dense with jargon, abbreviations and dosing instructions, and patients read them when they're tired, stressed and going home. Halo turns them into something you can read and listen to:

1. **Photograph or paste your papers.** On your phone, page by page, or paste the text.
2. **Get them back in plain words.** A short grade-6 summary (why you were in hospital, your medicines, what to do at home, your follow-ups), a daily medicine schedule, a "Call 911 if" list, and questions to ask your doctor.
3. **Trust what you read.** Every line points back to the line of the papers it came from. A safety checker compares each line with its source, and a section that fails shows the original text with "Ask your care team". Each medicine is compared with your hospital record: New, Changed, Stopped, or **Check dose with your care team**.
4. **Then just talk to VoiceOS:**
   - *"Why was I in the hospital?"*
   - *"What's furosemide for?"*
   - *"What's due tonight?"*
   - *"I gained 3 pounds today, is that bad?"*
   - *"I just took my carvedilol."*

Every answer is spoken back, shown as a VoiceOS card, and **pointed at the exact line of the papers** it came from. If the papers don't cover it, Halo says so: *"Your papers don't say. Please ask your care team."*

## The prompt

"You have 6 hours to build a web app that integrates VoiceOS." Lead sponsors: Units and VoiceOS (YC P25). Hayden Chen from VoiceOS judges, so **real VoiceOS integration has to work live** in the demo.

## How it works

```
Phone / laptop ──HTTPS + WSS──▶ Railway: apps/server (+ apps/web) ──▶ volume /data: 3 SQLite DBs
                                        ▲
Patient ──voice──▶ VoiceOS ──MCP (stdio)──▶ apps/mcp (on the demo laptop) ──HTTPS──┘
```

| Piece | What it does |
|---|---|
| `apps/web` | Mobile-first web app. **Add your papers** (camera or paste) · **Working on it** (the pipeline steps live) · **Summary** (plain sections, "Where does this come from?", read aloud) · **Home** (ask bar, up-next medicines) · **Medicines** (new / changed / same / stopped, compared with the hospital record, dose-conflict flag) · **Ask** (the answer, with the source line highlighted on the papers) · **Get help** (when to call 911, one-tap call) |
| `apps/server` | The pipeline: Scan (photos) → Extract → Lookup → Simplify → Safety checker, with retries and fallback to the original text. Grounded Q&A, symptom matching, dose log, WebSocket. Serves the built web app. Runs on Railway |
| `packages/db` | Three SQLite databases on the Railway volume at `/data`: **drug_reference** (openFDA labels), **medical_terms** (jargon → plain words), **hospital_records** (Synthea synthetic patients and medicines). Seeded on first boot |
| `apps/mcp` | The VoiceOS integration (`local-mcp`, 8 tools): `get_discharge_overview`, `list_medications`, `explain_medication`, `whats_due`, `explain_term`, `check_symptom`, `ask_discharge_papers`, `log_dose` (with a confirmation card) |

### Safety rules (non-negotiable)
- Nothing is said without a source line. No source → "ask your care team".
- Never resolve a conflict: *"Your papers say 12.5 mg, but your hospital record says 25 mg. Please check with your care team."*
- Never drop or soften a warning sign. Symptom answers quote the papers word for word.
- Synthetic patients only. Prototype, not medical advice.

## Docs (give these to your coding agent)

| File | What's in it |
|---|---|
| [`BUILD_PLAN.md`](BUILD_PLAN.md) | **The build plan.** The three databases and Railway, contracts (types, HTTP, WebSocket, MCP tools), who owns what, timeline, demo script. |
| [`docs/voiceos-cheat-sheet.md`](docs/voiceos-cheat-sheet.md) | VoiceOS integration facts: install path, card blocks, limits that silently drop cards |
| [`ACCESSIBILITY.md`](ACCESSIBILITY.md) | WCAG 2.2 AA: text size, reading mode, read aloud, high contrast, colour-blind safety, keyboard and voice access |
| [`PLAN.md`](PLAN.md) | Superseded first concept (circle-to-ask). Source of the Halo name and brand only |

## Design

Figma: **[Halo — Brand & Screens](https://www.figma.com/design/5gJBBjoJluc1W2n3tg2R5b)**, page **"Halo"**. The other pages are archived and shouldn't be built from.

| Frame | |
|---|---|
| 01 Showcase | The phone home screen surrounded by glass widgets: doses this week, notifications, care team, a voice answer with its source line, morning weight, when to get help |
| 02 Screens | Medicines · Ask (answer + highlighted line on the papers) · Get help |
| 03–05 | Logo, colour, typography |

**Colours: the HALO palette only. Don't add other hues, including red or green.**

**One exception:** Alarm red `#B42318` (ring `#E5484D`) appears only as the hover/focus flash on 911 targets (the `.hover-911` class in `apps/web/src/index.css`). Nothing else uses red.

| Token | Hex | Use |
|---|---|---|
| Deep Sky | `#0A35B8` | Gradients, emphasis, warning rows on the Get help screen |
| Sky | `#2457DB` | Primary buttons, active tab, links |
| Haze | `#5B83EA` | Chart marks, chips on blue |
| Cloud | `#A8BFF5` | Borders, avatars |
| Mist | `#E3EBFD` | Icon bubbles, soft panels |
| Ink | `#0D1747` | Text, the mic button, the Get help screen |
| Halo Lime | `#EEF8B4` | Voice / listening accents, the source-line highlight, **dose-conflict and warning flags** (always with an alert icon and words), the Call 911 button |
| Paper | `#F5F7FE` | App background |
| White | `#FFFFFF` | Cards (glass cards = white at 68% with background blur) |

**Web app layout (it's a web app, not a phone app):** a dashboard of white cards on the Paper canvas. Each card gets a title, at most one short muted line, then soft Paper rows. Aim for roughly **40% Paper canvas / 40% white cards / 20% accent**: Sky for buttons, active tab and icons; Ink for Call 911 and the listening pill; Lime only for warnings, the dose conflict and source highlights. The Mist → Sky gradient is for one hero moment at most (the Today "Up next" card), not whole panels.

**Type:** Inter for headings and UI (semibold, bundled via `@fontsource/inter`); Atkinson Hyperlegible (`font-body`) for the text patients read: bullets, warnings and answers (ACCESSIBILITY.md). Instrument Serif only for the "halo" wordmark. Corners: cards 24px, rows 16–20px, buttons fully rounded.

## Team

| Who | Owns |
|---|---|
| Ayaan | Frontend: Figma, then `apps/web` |
| Yusuf | VoiceOS, data and deploy: `apps/mcp`, `packages/db`, `data/`, Railway, demo, video |
| Dilan | Pipeline and API: `apps/server` |

## Rules to remember

Everything we submit must be built during the **10:00 AM to 4:00 PM** window. Libraries, frameworks, APIs and AI tools are fine. Every team submits an application video; judges care about what actually runs, how well it answers the prompt, and how much we shipped. **Submit by 3:50.**

## Running it

Needs Node 24+, and Bun for the VoiceOS tools.

```bash
npm install
```

```bash
cp apps/server/.env.example apps/server/.env
```

Put the NVIDIA key in `apps/server/.env` (`NVIDIA_API_KEY=`); never commit it. Without it the app still runs, but making a new summary and typed questions are off (`/api/status` shows `"llm": false`).

```bash
npm run dev:server
```

```bash
npm run dev -w apps/web
```

Server on http://localhost:8787, web on http://localhost:5173. With no server the web app shows the bundled sample ("Sample data"); `?demo=1` plays scripted voice events for rehearsal (never record the video in that mode).

Production (what Railway runs, see `railway.json`):

```bash
npm run build && npm start
```

VoiceOS: Settings → Agent Mode → Integrations → **Install from folder** → `apps/mcp`. Check the tools first:

```bash
cd apps/mcp && bun verify.ts
```

## Data and licences

Synthetic patients only; no real health information goes in.

| Data | Source | Notes |
|---|---|---|
| Drug labels (`drug_reference`) | openFDA drug label API, `api.fda.gov/drug/label.json` | U.S. FDA open data; see open.fda.gov terms. Shown as "general information from the FDA label, not your doctor’s instructions" |
| Hospital records (`hospital_record`) | Synthea synthetic sample data, `synthetichealth.github.io/synthea-sample-data`, plus `data/hospital_record*.json` | Synthetic patients; see the Synthea project for its licence |
| Medical terms (`medical_terms`) | `data/medical_terms.csv`, written by the team | |
| Drug list | `data/common_drugs.txt`, written by the team | Generic names looked up in openFDA |
| Discharge sheets | `data/samples/*.txt`, written by the team | Synthetic |
| Animation skills | `.claude/skills/`, from `iart-ai/web-animation-skills` | MIT |

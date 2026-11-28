# Day One Voice — Build Plan (Terminal X26, Day Zero)

> Rewrite of [day-one](https://github.com/Day-Zero-Hackathon-Team/day-one) from scratch for the VoiceOS prompt. **This replaces the HALO concept in `PLAN.md`.** HALO was generic circle-to-ask. This plan is a voice companion for one job: a patient asks VoiceOS about their own discharge sheet and medicines.
>
> Build window: **10:00 AM – 4:00 PM, Sat Nov 28 2026**. All code is written today. Judge: Hayden Chen (VoiceOS). Real VoiceOS integration has to work live.

---

## 1. The product in one paragraph

A patient gets home from hospital with a dense discharge sheet. They load it once into the Day One web app (paste text, pick a sample, or take a photo). From then on they just **talk to VoiceOS**: *"What's furosemide for?"*, *"What's due tonight?"*, *"Can I drink alcohol?"*, *"I gained 3 pounds today, is that bad?"*, *"I just took my carvedilol."* VoiceOS calls our MCP tools. Each answer comes back as a spoken sentence plus a VoiceOS result card, and the web app **highlights the exact line on the discharge sheet** the answer came from. Nothing is said without a source, and anything the papers don't cover gets *"Your papers don't say. Please ask your care team."*

---

## 2. Keep vs. drop from the old Day One

| Keep (rebuild today on the new stack) | Drop |
|---|---|
| Discharge sheet in: paste text, sample picker, photo (stretch) | **Zetaris**: JDBC, USL, `zetaris/`, `scripts/*zetaris*`, `ZETARIS_*` env, Java in the Dockerfile, every mention |
| Structured extraction with **source line ids** (`p1:L14`) | **Meterless Nightshift** (the old hackathon's required AI provider). Use NVIDIA Nemotron (hosted API) instead |
| Plain-language summary: why you were in hospital, medicines, home care, follow-ups, call-911 list | **H-MEM** engine (`engines/hmem`). One discharge sheet fits in a single prompt, so no memory engine is needed |
| Medicine schedule (morning / midday / evening / bedtime / as needed) | The 6-agent pipeline with retry loops (3–6 min per run). Replace it with 1 extraction call plus code checks, under 20 s |
| Medicine labels **new / changed / stopped / continued**, and the carvedilol dose-conflict story | The agent-conversation feed, signed receipts, the "How we made this" panel |
| Drug explanations (openFDA) and jargon glossary (BID, PRN, CHF…) | Docker/JDK setup, sample-replay mode |
| Safety rules: every line sourced, never resolve a conflict, never drop a warning, fall back to the original text | Accounts, multi-patient, auth |
| "Calm & Critical" design tokens, Inter + Atkinson Hyperlegible, Larger-text toggle | |

### What replaces Zetaris

Zetaris did three lookups. Each becomes a local file loaded into memory when the server starts:

| Was (Zetaris table) | Now | Built how |
|---|---|---|
| `drug_reference` (openFDA labels) | `data/drugs.json` | `scripts/fetch-drugs.ts` (written today) calls `api.fda.gov/drug/label.json` for the ~20 generics in our demo sheets and keeps purpose, warnings and side effects. Nemotron condenses each one to a plain sentence at ingest, and the result is cached in the file |
| `medical_terms` | `data/terms.csv` (~60 rows) | Written today. Covers every abbreviation in the demo sheets |
| `hospital_records` (Synthea) | `data/hospital_record.json` | One hand-written synthetic prior med list for the demo patient. It holds **carvedilol 25 mg** where the paper says 12.5 mg, so the conflict demo still works |

> **Ask the organisers at 10:00:** can we reuse the three *synthetic* sample discharge texts the team wrote for Day One, since they are data, not code? If not, write two new ones today (15 min with Claude). Do not copy any Day One source code.

---

## 3. Architecture

```
 Patient ──voice──▶ VoiceOS (desktop app)
                       │  stdio, MCP (local-mcp runtime)
                       ▼
                 apps/mcp  (bun, tools only, no state)
                       │  HTTP  localhost:8787   (8 s timeout per call)
                       ▼
                 apps/server  (Node 20+, Express + ws)
                  • holds the ONE current discharge record (memory + data.json)
                  • Nemotron: extraction at ingest, grounded Q&A
                  • code: schedule, glossary, drug lookup, record diff, safety checks
                       │  WebSocket push
                       ▼
                 apps/web  (Vite + React + Tailwind)
                  • load sheet · summary · med schedule · live "voice activity" rail
                  • highlights the source line of every voice answer
```

- **The browser never talks to VoiceOS.** VoiceOS → MCP tool → server → WebSocket → browser.
- **Do the slow work once, at ingest.** Extraction runs when the sheet is loaded (10–20 s, with a progress screen). Voice tools then read precomputed data and return in under 1 s. The only voice tool that calls Nemotron is `ask_discharge_papers`. It uses a fast model with an 8 s cap.
- Everything runs on the demo laptop. Deploying the web UI is optional and comes last.

### Stack

| Piece | Choice | Why |
|---|---|---|
| Monorepo | npm workspaces, TypeScript everywhere | Same as the HALO plan, so nobody re-decides |
| `apps/server` | Express + `ws`, port 8787, `openai` client pointed at `https://integrate.api.nvidia.com/v1` | NVIDIA's hosted API is OpenAI-compatible |
| Models | `nvidia/nemotron-3-ultra-550b-a55b` for extraction at ingest (text; the photo stretch needs `nvidia/nemotron-3.5-super-vl-120b-a12b`), `nvidia/nemotron-3.5-lightning-30b-a3b` for voice Q&A. Both set in `.env` | Q&A sits inside a voice turn, so it has to be fast |
| `apps/mcp` | **bun**, scaffolded with `bunx @voiceos/integration-sdk init "Day One" --template fetch-and-show-list`, plus `@modelcontextprotocol/sdk` + `zod` | Every VoiceOS doc example uses bun. The scaffold gives us `verify.ts` and the manifest |
| `apps/web` | Vite + React + TS + Tailwind | |
| Secrets | `NVIDIA_API_KEY` in `apps/server/.env` (gitignored, first commit) | The MCP process never needs it |

---

## 4. Contracts (frozen at 10:30; change only with a team heads-up)

### 4.1 Types (`packages/shared/types.ts`)

```ts
type SourceId = string;               // "p1:L14", "p1:L14-16", "drug:furosemide", "term:BID", "record:carvedilol"

type Line = { id: SourceId; page: number; n: number; text: string };

type Med = {
  name: string;                       // as written, "Lasix"
  generic: string;                    // "furosemide"
  dose: string;                       // "40 mg"
  route?: string;                     // "PO", "SL"
  freq: string;                       // "BID", "qHS", "PRN chest pain"
  status: "new" | "changed" | "stopped" | "continued";
  note?: string;                      // "with food", "was 40 mg"
  times: ("morning" | "midday" | "evening" | "bedtime" | "as_needed")[];  // computed in CODE from freq
  plain: string;                      // "Water pill. Helps your body get rid of extra fluid."
  sideEffects: string[];              // max 3, from drugs.json
  keyWarning?: string;
  conflict?: { paper: string; record: string };   // dose differs from hospital_record.json
  sources: SourceId[];
};

type Item = { text: string; plain: string; sources: SourceId[] };

type DischargeRecord = {
  id: string;
  patient: { name: string; dob?: string };
  admitted?: string; discharged?: string; hospital?: string; attending?: string;
  lines: Line[];                      // numbered original text: the ground truth for every source
  diagnoses: Item[];
  meds: Med[];
  homeCare: Item[];                   // diet, activity, weigh daily...
  followUps: (Item & { who: string; when: string; dueDate?: string })[];
  warningSigns: (Item & { action: "call_911" | "go_to_er" | "call_doctor" })[];
  questionsForDoctor: string[];
  check: { pass: boolean; readingGrade: number; issues: string[] };
};

type DoseLog = { id: string; generic: string; takenAt: string; slot: Med["times"][number] };

type VoiceEvent = { id: string; at: number; tool: string; question?: string; answer: string; sources: SourceId[] };
```

### 4.2 Server HTTP (`http://localhost:8787`)

| Method | Path | Body → Response | Used by |
|---|---|---|---|
| POST | `/api/discharge` | `{ text } \| { images: string[] } \| { sample: string }` → `DischargeRecord` | web |
| GET | `/api/discharge` | → `DischargeRecord \| null` | web, mcp |
| GET | `/api/samples` | → `{ id, title }[]` | web |
| GET | `/api/meds?status=new\|changed\|stopped\|all` | → `Med[]` | mcp |
| GET | `/api/meds/:name` | fuzzy match on name or generic → `Med` or 404 with close matches | mcp |
| GET | `/api/schedule/next?now=ISO` | → `{ slot, at: ISO, meds: Med[], overdue: Med[] }` | mcp, web |
| GET | `/api/schedule/today` | → slots with meds and taken/not-taken | web |
| GET | `/api/terms/:term` | → `{ term, meaning, plain }` or 404 | mcp |
| POST | `/api/ask` | `{ question }` → `{ answered, answer, sources }` (Nemotron, grounded, 8 s) | mcp |
| POST | `/api/warnings/check` | `{ symptom }` → `{ matched: Item[], action, says }` | mcp |
| POST | `/api/doses` | `{ generic, takenAt?, slot? }` → `{ log: DoseLog, adherence: { taken, due } }` | mcp, web |
| GET | `/api/doses?date=` | → `DoseLog[]` | web |
| POST | `/api/voice-event` | `VoiceEvent` minus id/at → `{ ok }` (the server broadcasts it) | mcp |

Every response that carries an answer also carries `sources`. Otherwise the answer is "ask your care team".

### 4.3 WebSocket (`ws://localhost:8787/ws`), server → browser

```ts
type WsEvent =
  | { type: "discharge.progress"; step: "reading" | "extracting" | "checking"; detail?: string }
  | { type: "discharge.ready"; record: DischargeRecord }
  | { type: "voice.event"; event: VoiceEvent }                    // feeds the voice-activity rail
  | { type: "ui.highlight"; sources: SourceId[] }                 // glow the original lines + related card
  | { type: "ui.navigate"; view: "summary" | "meds" | "schedule" | "sheet" }
  | { type: "dose.logged"; log: DoseLog; adherence: { taken: number; due: number } };
```

### 4.4 VoiceOS tools (`apps/mcp`)

Keep it to **8 tools** with distinct names, so VoiceOS routes reliably. Each description starts with "Use when the user asks…". Each result is `{ ...facts, _voiceos_glance: { blocks } }`: VoiceOS narrates from the facts and never sees the card, so every fact goes in the data too. Every tool also `POST`s a `/api/voice-event` so the web UI reacts.

| Tool | Args | Returns (facts) | Card (1–3 blocks, caps pre-trimmed) | Example phrases |
|---|---|---|---|---|
| `get_discharge_overview` | – | diagnosis, dates, follow-ups, # meds | `header` "Your hospital stay" + `keyValue` (≤5 pairs) | "Why was I in the hospital?", "When's my follow-up?" |
| `list_medications` | `filter?: new\|changed\|stopped\|all` | meds with dose, freq, status | `list` ≤6 rows, `badge` New/Changed (neutral), Stopped (bad); header trailing "+1 more" if over 6 | "What medicines am I on?", "What did they stop?" |
| `explain_medication` | `name` | plain purpose, how to take, side effects, key warning, conflict | `header` + `keyValue`; `badges` "Check dose with care team" (bad) if conflict | "What's furosemide for?", "Why did my lisinopril change?" |
| `whats_due` | `when?: now\|tonight\|tomorrow` | next slot, meds, overdue | `countdown` to next slot + `list` of meds (overdue badge bad) | "What's due tonight?", "What do I take next?" |
| `explain_term` | `term` | meaning in plain words | `keyValue` | "What does BID mean?", "What's PRN?" |
| `check_symptom` | `symptom` | matched warning sign(s), exact paper text, action | `header` (tone bad) + `list` of matching warning signs | "I gained 3 pounds today, is that bad?", "I'm short of breath" |
| `ask_discharge_papers` | `question` | answered, answer (≤3 sentences), source lines quoted | `header` + `list` of source lines (p1:L22 …) | "Can I drink alcohol?", "Can I shower?" |
| `log_dose` ⚠ acting | `medication`, `time?` | logged, adherence today | `progress` ring (`max` = doses due, NOT 1) + `stats` | "I just took my carvedilol" |

`log_dose` **must** declare a `confirmation` (select for medication, textField for time). The handler validates the user-edited values again. All the other tools are read-only and **must not** declare one.

**Safety in the tool layer (non-negotiable):**
- `check_symptom` never diagnoses. It says what the papers say to do, word for word, and for a matching 911 sign it leads with "Your papers say to call 911 if…". No match → "Your papers don't list that. If you're worried, call your care team, or 911 in an emergency."
- `explain_medication` never resolves a conflict: *"Your papers say 12.5 mg but your hospital record says 25 mg. Please check with your care team before your next dose."*
- `ask_discharge_papers`: the server drops any cited source id that isn't in `record.lines`. No valid source → "ask your care team".
- Synthetic patients only. The VoiceOS docs say nothing about PHI, retention or logging of tool results.

### 4.5 Manifest sketch (`apps/mcp/voiceos.integration.json`)

```json
{
  "schemaVersion": 1,
  "id": "com.dayzero.dayone",
  "version": "0.1.0",
  "name": "Day One",
  "summary": "Ask about your hospital discharge papers and medicines by voice.",
  "publisher": { "id": "dayzero", "name": "Day Zero" },
  "runtime": { "kind": "local-mcp", "command": "bun", "args": ["server.ts"] },
  "permissions": [ { "kind": "network", "domains": ["localhost"] } ],
  "preferences": [
    { "name": "DAYONE_SERVER_URL", "title": "Day One server", "type": "text", "default": "http://localhost:8787" }
  ],
  "asr": { "vocabulary": ["Furosemide", "Lisinopril", "Carvedilol", "Clopidogrel", "Rosuvastatin", "Nitroglycerin", "Naproxen", "Day One", "BID", "PRN"] },
  "tools": [ "…8 tools from 4.4, each with name, title, description, inputSchema; log_dose with confirmation…" ]
}
```

Notes: `permissions` is an **array**. Every env var the code reads must be declared (undeclared ones arrive empty). The host honours only about **10 ASR terms**, so put the demo drugs first. It's not documented whether `network` is needed for localhost. Keep it unless `validate` rejects it.

---

## 5. Server internals (Dilan)

**Ingest pipeline** (`POST /api/discharge`), under 20 s:

1. **Number the lines** (code): split into pages (`--- page 2 ---` or form feed) and lines → `Line[]` with `pN:LX` ids. Photos: one Nemotron vision-model call per page that returns transcribed text, then the same numbering.
2. **Extract + simplify** (one Nemotron extract-model call, JSON output): numbered lines + glossary hits + `drugs.json` entries in → `DischargeRecord` fields with `plain` text and `sources` on every item. The prompt asks for grade-6 wording, ≤20 words per sentence, and every dose copied exactly.
3. **Code enrichment** (no LLM):
   - `times` from `freq`: daily/QD → morning, BID → morning + evening, TID → morning + midday + evening, qHS → bedtime, PRN → as_needed. Slot clock times: 08:00, 13:00, 18:00, 21:00.
   - `sideEffects` / `keyWarning` from `drugs.json`, `term:` sources from `terms.csv`.
   - `conflict` by diffing against `hospital_record.json`.
4. **Safety check** (code, ~40 lines): every med on the paper appears with its exact dose string; every line under the "call 911 / return to ED" heading maps to a `warningSigns` item; every item has ≥1 valid source; Flesch-Kincaid grade ≤ 7 on the `plain` text. On failure: one repair call with the issue list, then fall back to the original lines for that section, shown with "Ask your care team".
5. Save to `data.json`, broadcast `discharge.ready`. **Preload the demo sheet at server start**, so the demo never waits on ingest.

**Q&A** (`POST /api/ask`): Nemotron QA model, system prompt = the old Day One rules (plain words, ≤3 sentences, only from the given lines, cite line ids, `answered:false` if not covered, no new advice), plus the whole numbered sheet and the record JSON. Put the sheet first, since it's identical every call. `AbortSignal.timeout(8000)`. On timeout: "I couldn't check your papers in time. Please try again."

**Symptom match** (`/api/warnings/check`): keyword/number match first (weight + "pound/lb", "breath", "chest pain", "faint"), then a fast-model fallback that may only *choose among* the existing warning signs, never write new ones.

---

## 6. Web app (Ayaan)

Three views plus one always-on rail. Use the Day One design tokens: background `#F8F9FA`, text `#0F172A`, blue `#2563EB` for medicines and changes, crimson `#DC2626` only for red flags and stopped meds, green `#16A34A` for done, brand dot `#FF4A1C`; Inter for UI, Atkinson Hyperlegible for body copy.

| View | Contents |
|---|---|
| **Load** | Paste box, sample picker, photo picker (stretch), "Load my papers" button → progress screen driven by `discharge.progress` |
| **Summary** | Sections (why you were there · your medicines · at home · follow-ups) with a "Where does this come from?" toggle on every item; red "When to get help" card; med cards with New/Changed/Stopped tags and red conflict tag |
| **Today** | Schedule grid (morning / midday / evening / bedtime / as needed) with check marks from `dose.logged`, adherence ring, next-dose countdown |
| **Original sheet** (side panel) | The numbered lines. `ui.highlight` scrolls to them and glows them |
| **Voice rail** (right edge, always visible) | Live feed of `voice.event`s: 🎙 question → answer → source chips. A "Listening through VoiceOS" pill. **This is what proves the integration on camera** |

Large touch targets, a Larger-text toggle, `prefers-reduced-motion` respected. The disclaimer goes in the footer: "Prototype, not medical advice. Follow your care team."

---

## 7. Who does what (3 people)

Each person owns one folder, so nobody edits the same files. The contracts in section 4 are how the pieces plug together.

| Person | Owns | Scope | Done when |
|---|---|---|---|
| **Ayaan** | **Frontend**: Figma design, then `apps/web` | **Design (10:00–11:00):** in Figma, design the Load, Summary, Today and Original-sheet views plus the Voice rail (section 6). Start from the old Day One Figma design system (tokens, type, components: <https://www.figma.com/design/gRugWJ5KP4UfoRbzYAMcIP>), but draw today's screens today. Cover the states: loading, conflict tag, fallback section, "ask your care team", server offline. **Build (11:00 on):** Vite + React + Tailwind from the frames. Work against `fixtures/record.json` and a fake WS event player until Dilan's server is up, then switch to the real `ws://localhost:8787/ws` | The demo sheet renders from the real server, and a voice question makes the Voice rail animate and the source line glow |
| **Yusuf** | **VoiceOS**: `apps/mcp`, and the demo | Sections 4.4 and 4.5. Scaffold with the VoiceOS SDK, write the 8 tools and their cards, `verify.ts` fixtures, install in VoiceOS on the demo laptop (the biggest risk, so first), `asr.vocabulary`, and the phrase cheat sheet. Until Dilan's endpoints exist, the tools read `fixtures/record.json`. Then: demo script (section 9), rehearsals, and the submission video. Also the `log_dose` confirmation card and the `triggerReminder` stretch | Speaking to VoiceOS returns a card **and** the web UI reacts; video recorded |
| **Dilan** | **Backend**: `apps/server`, `data/`, `scripts/` | Sections 4.2, 4.3 and 5: line numbering, the Nemotron extraction call, code enrichment (schedule, drug lookup, record diff), the safety-check function and its tests, `/api/ask` Q&A, symptom match, dose log, WebSocket. Data: `scripts/fetch-drugs.ts`, `data/terms.csv`, `data/hospital_record.json`, and the demo sheets (new ones if the organisers say no to reuse). Then the Zetaris-free README | `curl` on every endpoint returns the right data for the heart-failure sheet, and the safety check passes on all demo sheets |

**Shared, first 30 minutes:** Dilan pushes the monorepo skeleton and `packages/shared/types.ts` (section 4.1). Dilan writes `fixtures/record.json`: a hand-built `DischargeRecord` for the heart-failure sheet, so Ayaan and Yusuf can build against it before the server works.

**Handoffs to watch:**
- Ayaan ↔ Dilan: the WebSocket events (4.3) and `GET /api/discharge`. Agree on any new field in the PR, never silently.
- Yusuf ↔ Dilan: the HTTP endpoints (4.2). Yusuf's tools only call HTTP; they never import server code.
- Ayaan ↔ Yusuf: what the Voice rail shows per tool (`VoiceEvent`). Yusuf sends one per tool call.

**If someone finishes early:** Dilan takes the photo-ingest stretch; Ayaan takes the "Larger text" toggle, the reduced-motion pass and a landing hero for the video; Yusuf takes reminders.

---

## 8. Timeline (hard checkpoints)

| Time | Ayaan (frontend) | Yusuf (VoiceOS) | Dilan (backend) |
|---|---|---|---|
| 10:00–10:30 | Figma: layout + Summary view | Ask organisers (sample reuse, VoiceOS help on site). **Install a hello-world tool in VoiceOS** | Push skeleton, `types.ts`, `fixtures/record.json` |
| **10:30** | **Contracts frozen (section 4)** | | |
| 10:30–11:00 | Figma: Today, Original sheet, Voice rail, states | Scaffold `apps/mcp`, manifest, `list_medications` on the fixture | Line numbering, `fetch-drugs.ts`, `terms.csv` |
| 11:00–11:45 | Build Summary + Original sheet on the fixture | `explain_medication`, `whats_due`, `verify.ts` green | Extraction call, enrichment, `/api/discharge`, `/api/meds`, `/api/schedule` |
| **11:45** | **Checkpoint 1:** "What medicines am I on?" spoken to VoiceOS → list card in the VoiceOS notch | | |
| 11:45–12:45 | Today view, Voice rail, switch to the real WS, highlight | Remaining tools, switch to real HTTP, `log_dose` confirmation | `/api/ask`, warnings, doses, WebSocket, safety check |
| **12:45** | **Checkpoint 2 (MVP):** voice question → spoken answer + card + the source line glows. **Yusuf records a backup take immediately** | | |
| 12:45–2:30 | States, conflict tag, adherence ring, polish | Phrase tuning, `asr.vocabulary`, reminders (stretch), demo script | Safety-check tests on all sheets, photo ingest (stretch), README |
| **2:30** | **Feature freeze.** Bugs, phrasing, polish only | | |
| 2:30–3:30 | Rehearse ×3 together. Yusuf records the video and a fallback take | | |
| 3:30–3:50 | Dilan finishes the README, Yusuf submits by **3:50** | | |

---

## 9. Demo script (about 90 s)

1. "Going home from hospital, you get this." Show the dense heart-failure sheet. Load it: the summary appears.
2. *"Hey, what medicines am I on now?"* → VoiceOS list card with New/Changed/Stopped badges; the meds section glows on screen.
3. *"What's furosemide for?"* → "It's a water pill…" card; the "NEW: Furosemide 40 mg PO BID" line glows on the original sheet.
4. *"How much carvedilol do I take?"* → "Your papers say 12.5 mg, but your hospital record says 25 mg. Please check with your care team." Red badge. **The safety story.**
5. *"What's due tonight?"* → countdown card. *"I just took my carvedilol."* → confirmation card → Confirm → adherence ring fills on screen.
6. *"I gained 3 pounds since yesterday. Is that bad?"* → "Your papers say to go to the emergency room or call 911 if you gain more than 2 lb in a day…", red card. (The heart-failure sheet lists this under "Return to ED / call 911 if".)
7. *"Can I drink alcohol?"* → either a sourced answer or "Your papers don't say. Please ask your care team." Close: "Every answer comes from your own papers, and VoiceOS reaches them through our own MCP server."

---

## 10. Risks and fallbacks

| Risk | Fallback |
|---|---|
| VoiceOS won't load the integration | Docs path: Settings → Agent Mode → Integrations → **Install from folder**, then Reload. If that fails, the voiceos.com guide path: Settings → Custom Integrations → launch command `bun /abs/path/apps/mcp/server.ts`. Run `bunx @voiceos/integration-sdk validate` first. **Never write to stdout** in `apps/mcp`; log with `console.error` (it shows in the integration log view). Ask the VoiceOS team on site early |
| Wrong tool picked by voice | Sharpen descriptions ("Use when the user asks…"), keep the 8 tools distinct, rehearse exact phrases, add drug names to `asr.vocabulary` |
| Card silently missing | Over-cap or off-schema blocks are **dropped, not truncated**. Pre-trim: titles 60, list rows 6, row subtitles 72, stat values 20, keyValue 5 pairs; icons only from the allowlist (`heart`, `clock`, `timer`, `check`, `x`, `list`, `note`, `calendar`, `bolt`…). `verify.ts` fixtures catch this |
| Q&A too slow for a voice turn | Fast Nemotron model, 8 s cap. Most demo questions are answered by the instant code tools, not Q&A |
| Server not running when VoiceOS calls | Every tool catches fetch errors and throws "Day One isn't running on this computer. Open the Day One app and try again." |
| Photo OCR misreads a dose | Photo is stretch only. The demo uses pasted text. Doses are checked against the line text by code |
| Merge hell | Each person owns their own folder. Contracts in section 4 are frozen |

---

## 11. Setup checklist (10:00)

- [ ] Organisers confirm: reuse synthetic sample texts? yes / no
- [ ] `NVIDIA_API_KEY` (build.nvidia.com) shared privately; `.env` in `.gitignore` in the first commit
- [ ] Bun installed on the demo laptop; VoiceOS installed and signed in on it
- [ ] Demo laptop: Yusuf's (VoiceOS runs there) · Video owner: Yusuf
- [ ] Ayaan has the old Day One Figma file open and a new page for today's screens
- [ ] Old `PLAN.md` (HALO) marked superseded once the team agrees on this plan

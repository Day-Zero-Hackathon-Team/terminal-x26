# Halo — Build Plan (Terminal X26, Day Zero)

> **Halo turns hospital discharge papers into plain words you can read and listen to.** A patient photographs or pastes their papers and gets back a plain-language, sourced, safety-checked version. VoiceOS is how they use it at home, hands-free: it sits on top of the summary, not instead of it. This replaces the circle-to-ask concept in `PLAN.md`; the Halo name and brand carried over.
>
> Build window: **10:00 AM – 4:00 PM, Sat Nov 28 2026**. All code is written today. Judge: Hayden Chen (VoiceOS). Real VoiceOS integration has to work live.

---

## 1. The product

Discharge papers are dense with jargon, abbreviations and dosing instructions. Patients read them when they're tired and stressed and going home, which is when they're easiest to misread. Halo:

1. **Takes the papers in.** Photograph each page on a phone, paste the text, or pick a sample.
2. **Makes them plain.** A short grade-6 summary in four sections (why you were in hospital · your medicines · what to do at home · your follow-up visits), a daily **medicine schedule**, a **"Call 911 / go to the ER if"** card, and **questions to ask your doctor**.
3. **Checks itself.** Every bullet points back to the line of the papers it came from ("Where does this come from?"). A safety checker compares each bullet with its source: doses unchanged, no new advice, no warning sign dropped, reading level ≤ grade 7. A section that still fails is replaced by the **original text** with "Ask your care team".
4. **Compares with the hospital record.** Each medicine is tagged **New / Changed / Stopped / Same as before**, and a dose that differs from the record without the papers saying so is flagged **Check with your care team** (the carvedilol 12.5 mg vs 25 mg story).
5. **Talks.** The summary is read aloud with the current line highlighted. Through **VoiceOS** the patient can ask *"Read me my medicines"*, *"What's furosemide for?"*, *"What's due tonight?"*, *"Can I drink alcohol?"*, *"I gained 3 pounds today, is that bad?"*, *"I just took my carvedilol."* Each answer is spoken, shown as a VoiceOS card, and the source line glows on screen.

Nothing is said without a source. Anything the papers don't cover gets *"Your papers don't say. Please ask your care team."*

---

## 2. Scope

| In (built today) | Out |
|---|---|
| **Photo-first input** (phone camera, 1–10 pages), paste text, sample picker, PDF with a text layer | Accounts, auth, multi-patient history |
| **The pipeline:** Scan → Extract → Lookup → Simplify → Safety checker → Read-aloud, with a live progress screen, **under 60 s** with parallel Nemotron calls | A full agent-conversation log, signed receipts, per-call model lists |
| Source ids on everything (`p1:L14`, `drug:furosemide`, `term:BID`, `record:carvedilol`) | Local or GPU models: Nemotron through NVIDIA's hosted API only |
| Safety checker with retries (max 2, only failing sections), then **fallback to the original** | Docker images, replaying recorded responses |
| Summary sections, "Where does this come from?" panel, "When to get help" card, med schedule, **"Compared with your hospital record" table**, questions for the doctor | |
| **Read-aloud** with bullet and word highlighting (browser speech) | |
| Q&A over the patient's own papers, with sources | |
| A short **agent activity feed** (handoff, critique, retry, fallback) on the progress screen | |
| The **Halo brand**: HALO palette, Instrument Serif + Geist, the Halo Figma screens (README → Design), Larger-text toggle and the rest of `ACCESSIBILITY.md` | |

> **Ask the organisers at 10:00:** can we reuse synthetic sample discharge sheets, a medical-terms CSV (~200 terms) and a common-drugs list (~220 drugs) that we wrote before today, since they are data, not code? If not, write two new sheets, a ~60-term CSV and a ~40-drug list today (30 min with an AI assistant). The seed scripts in section 4.3 are written today.

---

## 3. Architecture

```
 Phone / laptop browser ──HTTPS + WSS──▶  Railway service "halo"
   (apps/web, served by the server)        apps/server (Node 24, Express + ws, $PORT)
                                            • job pipeline: Scan → Extract → Lookup → Simplify → Safety
                                            • Nemotron (Ultra for text, Super VL for photos, Lightning for voice Q&A)
                                            • serves apps/web/dist as static files
                                            • reads 3 SQLite DBs + writes state, all on the volume
                                                      │
                                            Railway volume mounted at /data
                                              /data/drug_reference.db
                                              /data/medical_terms.db
                                              /data/hospital_records.db
                                              /data/state.json   (current record, dose log)
                                                      ▲
                                                      │ HTTPS (8 s timeout per call)
 Patient ──voice──▶ VoiceOS (desktop app, demo laptop)
                       │ stdio, MCP (local-mcp runtime)
                       ▼
                 apps/mcp (bun, tools only, no state) ─────────┘
```

- **One Railway service** runs the API, the WebSocket and the built web app, so there's one URL and no CORS. It has one volume at `/data`.
- **VoiceOS stays local.** It launches `apps/mcp` on the demo laptop over stdio (the documented `local-mcp` path). The MCP process is a thin proxy that calls the Railway URL. The cheat sheet recommends exactly this.
- **The browser never talks to VoiceOS.** VoiceOS → MCP tool → server → WebSocket → browser.
- **Deploying gives us the phone.** A real HTTPS URL means the patient can open Halo on their phone and photograph the papers, while VoiceOS runs on the laptop. The on-screen highlight works on both because every connected client gets the WebSocket events.
- **Local dev is the same code.** `DB_DIR=./data/db`, server on `localhost:8787`, the MCP preference points at localhost.

### Stack

| Piece | Choice | Why |
|---|---|---|
| Monorepo | npm workspaces, TypeScript everywhere | |
| `apps/server` | Node 24, Express + `ws`, `openai` client pointed at `https://integrate.api.nvidia.com/v1`, run with `tsx` | NVIDIA's hosted API is OpenAI-compatible and free for developers |
| `packages/db` | **`node:sqlite`** (built into Node 24, `DatabaseSync`) + `fflate` (unzip Synthea) | No native build step on Railway. If `node:sqlite` misbehaves, swap in `better-sqlite3`; the API is nearly identical |
| Models | `nvidia/nemotron-3.5-super-vl-120b-a12b` for Scan (photos only), `nvidia/nemotron-3-ultra-550b-a55b` for Extract / Simplify / Safety, `nvidia/nemotron-3.5-lightning-30b-a3b` for voice Q&A and symptom matching. All three set in `.env` | Ultra is text-only, so photos go through Super VL first. Ultra is a reasoning model: give it a generous `max_tokens`. Voice answers have to fit a voice turn |
| `apps/mcp` | **bun**, `bunx @voiceos/integration-sdk init "Halo" --template fetch-and-show-list`, `@modelcontextprotocol/sdk`, `zod` | All VoiceOS examples use bun |
| `apps/web` | Vite + React + TS + Tailwind, built to `apps/web/dist` | |
| Deploy | Railway, one service, one volume, `railway.json` in the repo | |
| Secrets | `NVIDIA_API_KEY` (build.nvidia.com; one key covers all three models) in Railway variables and in a gitignored `apps/server/.env` | The MCP process never needs it |

---

## 4. The three databases

Halo's reference data lives in three SQLite files. Each is a separate file on the Railway volume. All three are **reference data**: the server opens them read-only once seeded (the only exception is a cached `plain_purpose` column in `drug_reference`).

| DB file | Source | Used for | Size |
|---|---|---|---|
| `drug_reference.db` | [openFDA drug labels](https://open.fda.gov/apis/drug/label/) (public domain), one label per drug in the drug list | Plain-language purpose, side effects and warnings for each medicine. Feeds Simplify, `explain_medication`, and the source panel (`drug:x`) | ~220 rows, < 5 MB |
| `medical_terms.db` | The hand-made terms CSV (BID, PRN, CHF, qHS, SOB…) | Jargon → plain words. Feeds Extract (term hits), Simplify, `explain_term`, the source panel (`term:X`) | ~200 rows |
| `hospital_records.db` | [Synthea](https://synthetichealth.github.io/synthea/) sample CSVs: `patients`, `encounters`, `medications` (Apache 2.0, fully synthetic) | Matching the patient on the papers to a hospital record, and labelling each medicine **new / changed / stopped / continued**, plus dose conflicts (`record:x`) | tens of MB |

Synthetic data only. The demo never touches real patient data, and the deployed URL holds nothing real.

### 4.1 Schemas

```sql
-- drug_reference.db
CREATE TABLE drugs (
  id             TEXT PRIMARY KEY,         -- 'drug:furosemide'
  generic_name   TEXT NOT NULL UNIQUE,     -- lowercase
  brand_names    TEXT,                     -- '; '-joined, as openFDA gives them
  purpose        TEXT,                     -- indications_and_usage or purpose, trimmed to 2000 chars
  side_effects   TEXT,                     -- adverse_reactions
  warnings       TEXT,                     -- warnings_and_cautions / warnings
  boxed_warning  TEXT,
  route          TEXT,
  openfda_set_id TEXT,
  plain_purpose  TEXT,                     -- one plain sentence, written by the model on first use, then cached
  fetched_at     TEXT
);
CREATE TABLE drug_aliases (                -- brand and spelling variants → generic
  alias        TEXT PRIMARY KEY,           -- lowercase: 'lasix', 'coreg', 'nitrostat'
  generic_name TEXT NOT NULL REFERENCES drugs(generic_name)
);

-- medical_terms.db
CREATE TABLE terms (
  term           TEXT PRIMARY KEY COLLATE NOCASE,   -- 'BID'
  category       TEXT,                               -- dosing | condition | procedure | ...
  meaning        TEXT,                               -- 'twice daily'
  plain_language TEXT                                -- 'two times a day'
);

-- hospital_records.db  (Synthea column names kept as-is)
CREATE TABLE patients    (Id TEXT PRIMARY KEY, BIRTHDATE TEXT, DEATHDATE TEXT, FIRST TEXT, LAST TEXT, GENDER TEXT, ...);
CREATE TABLE encounters  (Id TEXT PRIMARY KEY, START TEXT, STOP TEXT, PATIENT TEXT, ENCOUNTERCLASS TEXT, DESCRIPTION TEXT, ...);
CREATE TABLE medications (START TEXT, STOP TEXT, PATIENT TEXT, ENCOUNTER TEXT, CODE TEXT, DESCRIPTION TEXT, ...);
CREATE INDEX patients_dob  ON patients(BIRTHDATE);
CREATE INDEX meds_patient  ON medications(PATIENT, START);
-- every DB also gets: CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT);  -- seeded_at, source, row counts
```

Load every Synthea column from the CSV header (`TEXT` for all), so we don't have to agree the full column list now.

### 4.2 Query module (`packages/db/src/index.ts`)

The server only touches the databases through these functions. They're fixed lookups, never model-written SQL.

```ts
openDbs(dir = process.env.DB_DIR ?? "./data/db"): void   // opens the 3 files read-only once seeded
status(): { drugs: Ready; terms: Ready; hospital: Ready } // Ready = { ready: boolean; rows: number; seededAt?: string }

lookupDrugs(names: string[]): DrugRow[]          // matches generic_name or drug_aliases, case-insensitive
setPlainPurpose(generic: string, text: string)   // the one write, to the plain_purpose cache column
lookupTerms(tokens: string[]): TermRow[]         // tokens found in the papers' text

findPatient(p: { dob?: string; first?: string; last?: string }): PatientRow | null
  // match on BIRTHDATE (normalised to YYYY-MM-DD) plus LAST, case-insensitive.
  // Synthea appends digits to names ("Franklin857 Kris322"), so strip /\d+$/ before comparing.
activeMeds(patientId: string, asOf: string): RecordMed[]
  // medications where START <= asOf and (STOP is empty or STOP > asOf), newest first
parseSyntheaMed(description: string): { generic: string; dose?: string }
  // "carvedilol 25 MG Oral Tablet" → { generic: "carvedilol", dose: "25 mg" }
```

The diff against the papers (`new / changed / stopped / continued / not on your papers`, plus `conflict`) lives in the server's Lookup step, not in `packages/db`.

### 4.3 Seeding (`packages/db/scripts/seed.ts`)

One command builds any missing DB into `DB_DIR`: `npm run db:seed` (flags: `--only drugs|terms|hospital`, `--force`).

| DB | How it's built | Time |
|---|---|---|
| `medical_terms` | Read `data/medical_terms.csv` from the repo, insert | < 1 s |
| `drug_reference` | For each name in `data/common_drugs.txt`: `GET api.fda.gov/drug/label.json?search=openfda.generic_name:"<name>"&limit=25`, pick the best label (exact generic match, then single-ingredient salt, has a route, not a kit, oral preferred, most sections), trim each section to 2000 chars. Retry 429/5xx twice. Brand names go into `drug_aliases`. `OPENFDA_API_KEY` is optional | 2–5 min |
| `hospital_records` | Download the Synthea CSV sample zip, unzip only `patients.csv`, `encounters.csv`, `medications.csv` with `fflate`, bulk insert inside one transaction per table | 1–2 min |

Rules:
- **Write to `<name>.db.tmp`, then rename.** A crash mid-seed never leaves a half-built DB that looks ready.
- **Idempotent.** The server skips any DB whose `meta.seeded_at` exists.
- **Check the demo patients.** After the hospital seed, look up each demo sheet's patient by DOB + last name. If one is missing from the Synthea sample, insert a synthetic row for them from `data/demo_patients.json` (patient + active meds, including **carvedilol 25 MG Oral Tablet** for the heart-failure patient, so the conflict demo always works).
- **Pin the Synthea URL** that gives the smallest CSV zip that still contains the demo patients. Check its size at 10:30.

### 4.4 On Railway

- **Volume:** one volume attached to the `halo` service, mounted at **`/data`**. Set `DB_DIR=/data`.
- **Seed on boot, in the background.** Volumes are mounted at runtime, not during the build, so the DBs can't be baked into the image. At start the server calls `listen()` first (so the healthcheck passes), then runs the seed for any missing DB. `GET /api/status` reports each DB as seeding / ready. The first deploy takes ~5 min to be fully ready; every later deploy reuses the volume and is ready at once.
- **While a DB is still seeding** the pipeline keeps going without it: no drug explanations, no hospital-record comparison, and a status pill says so. Demo-day rule: **deploy before 12:45** so the volume is seeded long before the video.
- **One replica.** A volume can only be attached to one instance, and Railway stops the old deployment before the new one mounts the volume, so each redeploy has a few seconds of downtime. **No redeploys during the video.**
- **Reseed:** set `DB_RESEED=drugs` (or `all`) and redeploy, then remove the variable.
- `state.json` (current record, dose log, Q&A history) also lives on `/data`, so it survives redeploys.

`railway.json`:

```json
{
  "$schema": "https://railway.com/railway.schema.json",
  "build": { "builder": "RAILPACK", "buildCommand": "npm ci && npm run build" },
  "deploy": {
    "startCommand": "npm run start -w apps/server",
    "healthcheckPath": "/api/health",
    "restartPolicyType": "ON_FAILURE"
  }
}
```

Railway variables: `NVIDIA_API_KEY`, `DB_DIR=/data`, `OPENFDA_API_KEY` (optional), `HALO_DEMO_KEY` (optional shared header for the MCP → server calls). Node 24 comes from `"engines": { "node": "24.x" }` in the root `package.json`. Generate a `*.up.railway.app` domain and put it in the MCP manifest (section 5.5).

---

## 5. Contracts (frozen at 10:30; change only with a team heads-up)

### 5.1 Types (`packages/shared/types.ts`)

```ts
type SourceId = string;   // "p1:L14", "p1:L14-16", "drug:furosemide", "term:BID", "record:carvedilol"

type Line = { id: SourceId; page: number; n: number; text: string };

type Bullet = { id: string; text: string; sources: SourceId[] };
type Section = { key: "stay" | "meds" | "home" | "followups"; title: string; bullets: Bullet[] };
type Fallback = { key: Section["key"]; title: string; original: Line[] };   // shown with "Ask your care team"

type Med = {
  name: string; generic: string; dose: string; route?: string; freq: string;   // as written on the papers
  status: "new" | "changed" | "stopped" | "continued";
  recordStatus?: "same" | "new" | "changed" | "stopped" | "not_in_record";     // from hospital_records.db
  note?: string;
  times: ("morning" | "midday" | "evening" | "bedtime" | "as_needed")[];        // computed in CODE from freq
  plain: string;            // from drug_reference.plain_purpose
  sideEffects: string[];    // max 3
  keyWarning?: string;
  conflict?: { paper: string; record: string };
  sources: SourceId[];
};

type Warning = Bullet & { action: "call_911" | "go_to_er" | "call_doctor" };

type DischargeRecord = {
  id: string;
  patient: { name: string; dob?: string; matchedRecordId?: string };
  admitted?: string; discharged?: string; hospital?: string; attending?: string;
  lines: Line[];                   // ground truth for every p-source
  sections: Section[];
  fallbacks: Fallback[];
  meds: Med[];
  recordOnlyMeds: { generic: string; dose?: string; sources: SourceId[] }[];   // in the record, not on the papers
  followUps: (Bullet & { who: string; when: string; dueDate?: string })[];
  warnings: Warning[];
  questionsForDoctor: string[];
  lookups: Record<SourceId, { kind: "drug" | "term" | "record"; label: string; text: string }>;  // for the source panel
  check: { pass: boolean; readingGrade: number; retries: number; issues: { bullet: string; type: string; fix?: string }[] };
};

type JobStep = { agent: "scan" | "extract" | "lookup" | "simplify" | "safety"; status: "waiting" | "running" | "done" | "failed"; detail?: string };
type AgentMsg = { at: number; from: string; to: string; kind: "handoff" | "critique" | "retry" | "fallback" | "info"; text: string };

type DoseLog = { id: string; generic: string; takenAt: string; slot: Med["times"][number] };
type VoiceEvent = { id: string; at: number; tool: string; question?: string; answer: string; sources: SourceId[] };
```

### 5.2 Server HTTP (same paths locally and on Railway)

| Method | Path | Body → Response | Used by |
|---|---|---|---|
| GET | `/api/health` | → `200 { ok: true }` as soon as the server listens | Railway |
| GET | `/api/status` | → `{ llm: bool, dbs: status(), vision: bool }` | web |
| GET | `/api/samples` | → `{ id, title, text }[]` | web |
| POST | `/api/jobs` | `{ text } \| { images: string[] } \| { sample }` → `{ id }` (progress over WS) | web |
| GET | `/api/jobs/:id` | → `{ status, steps, messages, record? , rescan? }` | web (reconnect) |
| GET | `/api/discharge` | → `DischargeRecord \| null` (the current one) | web, mcp |
| GET | `/api/summary/:section` | `stay\|meds\|home\|followups\|warnings\|questions` → bullets | mcp |
| GET | `/api/meds?status=new\|changed\|stopped\|all` | → `Med[]` | mcp |
| GET | `/api/meds/:name` | fuzzy on name/generic/alias → `Med`, or 404 with close matches | mcp |
| GET | `/api/schedule/next?now=ISO` | → `{ slot, at, meds, overdue }` | mcp, web |
| GET | `/api/schedule/today` | → slots with meds and taken / not taken | web |
| GET | `/api/terms/:term` | → `{ term, meaning, plain }` from `medical_terms.db`, or 404 | mcp, web |
| POST | `/api/ask` | `{ question }` → `{ answered, answer, sources }` (Lightning, 8 s cap) | mcp, web |
| POST | `/api/warnings/check` | `{ symptom }` → `{ matched: Warning[], action, says }` | mcp |
| POST | `/api/doses` | `{ generic, takenAt?, slot? }` → `{ log, adherence: { taken, due } }` | mcp, web |
| POST | `/api/voice-event` | `VoiceEvent` minus id/at → `{ ok }` (broadcast) | mcp |

Every answer carries `sources`; without one, the answer is "ask your care team". MCP calls send `x-halo-key` if `HALO_DEMO_KEY` is set.

### 5.3 WebSocket (`/ws`), server → every connected browser

```ts
type WsEvent =
  | { type: "job.step"; jobId: string; step: JobStep }
  | { type: "job.message"; jobId: string; msg: AgentMsg }           // agent activity feed
  | { type: "job.rescan"; jobId: string; pages: { page: number; problem: string }[] }
  | { type: "discharge.ready"; record: DischargeRecord }
  | { type: "voice.event"; event: VoiceEvent }                       // voice rail
  | { type: "ui.highlight"; sources: SourceId[] }                    // glow the lines + the related bullet
  | { type: "ui.navigate"; view: "summary" | "meds" | "today" | "sheet" }
  | { type: "ui.readAloud"; section: Section["key"] | "warnings" }   // VoiceOS asked to hear a section: highlight bullets in order
  | { type: "dose.logged"; log: DoseLog; adherence: { taken: number; due: number } };
```

### 5.4 VoiceOS tools (`apps/mcp`)

**8 tools** with distinct names, already built in `apps/mcp` (`bun verify.ts`). Each description starts with "Use when the user asks…". Each result is `{ ...facts, _voiceos_glance: { blocks } }`. VoiceOS narrates from the facts and never sees the card, so every fact goes in the data. Every tool also `POST`s `/api/voice-event`.

| Tool | Args | Facts returned | Card (1–3 blocks, pre-trimmed) | Example phrases |
|---|---|---|---|---|
| `get_discharge_overview` | – | diagnosis in plain words, dates, doctors, follow-ups, medicine count | `header` "Your hospital stay" + `keyValue` (≤5 pairs) | "Why was I in the hospital?", "When's my follow-up?" |
| `list_medications` | `filter?: new\|changed\|stopped\|all` | meds with dose, freq, status, conflict | `list` ≤6, `badge` New/Changed (neutral), Stopped / Check dose (bad) | "What medicines am I on?", "What did they stop?" |
| `explain_medication` | `name` | plain purpose and side effects (drug_reference.db), how to take it, record comparison, conflict | `header` + `keyValue`; `badges` "Check dose with care team" (bad) on conflict | "What's furosemide for?", "Why did my lisinopril change?" |
| `whats_due` | `when?: now\|tonight\|tomorrow` | next slot, meds, overdue | `countdown` + `list` | "What's due tonight?" |
| `explain_term` | `term` | meaning from medical_terms.db | `keyValue` | "What does BID mean?" |
| `check_symptom` | `symptom` | matched warning sign(s), exact paper text, action | `header` (tone bad) + `list` | "I gained 3 pounds today, is that bad?" |
| `ask_discharge_papers` | `question` | answered, answer (≤3 sentences), source lines | `header` + `list` of source lines | "Can I drink alcohol?", "Can I shower?" |
| `log_dose` ⚠ acting | `medication`, `time?` | logged, adherence today | `progress` (`max` = doses due) + `stats` | "I just took my carvedilol" |

- **Stretch, 9th tool:** `read_summary` (`section?: stay|meds|home|followups|warnings|questions`) returns that section's bullets in order and sends `ui.readAloud`, so the web app highlights each bullet as VoiceOS speaks it. Read-aloud by voice.
- `log_dose` **must** declare a `confirmation` (select for medication, textField for time) and re-validate the edited values. The rest are read-only and must not declare one.

**Safety in the tool layer (non-negotiable):**
- `check_symptom` never diagnoses. It repeats what the papers say to do, word for word. For a 911 sign it leads with "Your papers say to call 911 if…". No match → "Your papers don't list that. If you're worried, call your care team, or 911 in an emergency."
- `explain_medication` never resolves a conflict: *"Your papers say 12.5 mg but your hospital record says 25 mg. Please check with your care team before your next dose."*
- `ask_discharge_papers`: the server drops any cited source id that isn't in `record.lines`. No valid source → "ask your care team".
- Drug facts from `drug_reference.db` are labelled as coming from the FDA label, never presented as the doctor's instructions.

### 5.5 Manifest sketch (`apps/mcp/voiceos.integration.json`)

```json
{
  "schemaVersion": 1,
  "id": "com.dayzero.halo",
  "version": "0.1.0",
  "name": "Halo",
  "summary": "Hear and ask about your hospital discharge papers and medicines.",
  "publisher": { "id": "dayzero", "name": "Day Zero" },
  "runtime": { "kind": "local-mcp", "command": "bun", "args": ["server.ts"] },
  "permissions": [ { "kind": "network", "domains": ["halo-production.up.railway.app", "localhost"] } ],
  "preferences": [
    { "name": "HALO_SERVER_URL", "title": "Halo server", "type": "text", "default": "https://halo-production.up.railway.app" },
    { "name": "HALO_DATA_SOURCE", "title": "Data source", "type": "text", "default": "auto" },
    { "name": "HALO_DEMO_KEY", "title": "Demo key", "type": "text", "default": "" }
  ],
  "asr": { "vocabulary": ["Furosemide", "Lisinopril", "Carvedilol", "Clopidogrel", "Rosuvastatin", "Nitroglycerin", "Naproxen", "Halo", "BID", "PRN"] },
  "tools": [ "…the 8 tools from 5.4; log_dose with confirmation…" ]
}
```

The manifest in `apps/mcp` today allows only `localhost`; add the real Railway domain to `permissions` and the `HALO_SERVER_URL` default once Railway generates it. `permissions` is an **array**. Every env var the code reads must be declared (undeclared ones arrive empty). The host honours only about **10 ASR terms**, so the demo drugs go first.

---

## 6. Server pipeline (Dilan)

`POST /api/jobs` runs the pipeline and finishes in **under 60 s**. Every step emits `job.step`; every handoff, critique, retry and fallback emits a `job.message`.

| # | Step | How | Notes |
|---|---|---|---|
| 1 | **Scan** (photos only) | One Super VL vision call per page, in parallel → transcribed text + `unreadable?: reason` | Unreadable page → `job.rescan` "please retake page 2 (blurry)". Text and text-layer PDFs skip this step |
| 2 | **Number lines** (code) | Split pages (`--- page 2 ---` or form feed) and lines → `Line[]` with `pN:LX` | |
| 3 | **Extract** | One Ultra call, JSON output → patient, dates, diagnoses, meds (dose copied exactly), follow-ups, warning signs, restrictions, unknown terms, each with `sources` | Code check: every med's dose string appears on its source line, otherwise one re-extract of that med |
| 4 | **Lookup** (code + SQL, no LLM) | `lookupDrugs`, `lookupTerms`, `findPatient` + `activeMeds` → `lookups`, `recordStatus`, `conflict`, `recordOnlyMeds`. `times` from `freq` (daily → morning, BID → morning + evening, TID → + midday, qHS → bedtime, PRN → as needed; slots 08:00 / 13:00 / 18:00 / 21:00) | Unknown drug → `job.message` critique back to Extract to re-check the name once (often a misread) |
| 5 | **Simplify** | Ultra, **4 parallel calls** (stay + follow-ups · meds · home · warnings + questions). Grade 6, ≤ 20 words per sentence, every bullet sourced, doses copied exactly, conflicts phrased as "check with your care team". `plain_purpose` for each drug is written here if not cached, then saved with `setPlainPurpose` | |
| 6 | **Safety checker** | Code: every paper dose appears unchanged, every warning line maps to a `Warning`, every bullet has a valid source, Flesch-Kincaid ≤ 7. Then a **separate** Ultra call that flags added advice or changed meaning, bullet by bullet, against its sources | Fail → back to Simplify for **only the failing sections**, max 2 retries → still failing → `Fallback` with the original lines |
| 7 | Save + broadcast | Write `state.json`, emit `discharge.ready` | **Preload the heart-failure sample at boot** so the demo never waits on ingest |

**Q&A** (`/api/ask`): Lightning, with these rules: plain words, ≤ 3 sentences, only from the given lines, cite line ids, `answered: false` if not covered, no new advice. The numbered sheet goes first, since it's identical every call. `AbortSignal.timeout(8000)`; on timeout, "I couldn't check your papers in time. Please try again."

**Symptom match** (`/api/warnings/check`): keyword and number match first (weight + pound/lb, breath, chest pain, faint), then a Lightning fallback that can only *pick from* the existing warnings, never write new ones.

---

## 7. Web app (Ayaan)

Design and build in the **Halo Figma file** (<https://www.figma.com/design/5gJBBjoJluc1W2n3tg2R5b>, page "Halo"). Home, Medicines, Ask and Get help already exist there; Add your papers, Working on it and Summary are new frames in the same style. The voice rail sits on top of every screen.

| View | Contents |
|---|---|
| **Add your papers** | Photo / Text tabs. Photo opens the phone camera, 1–10 pages, thumbnails "Page N", shrunk to 1800 px before upload. Text box (`--- page 2 ---` for a new page), sample picker, **Make it plain**. Rescan message per page. Status pills: model, the three DBs (seeding / ready), photo reading |
| **Working on it** | The five steps (Scan, Extract, Lookup, Simplify, Safety checker) with waiting / running / done / failed / "revision 1", plus a short readable **agent activity feed** from `job.message` ("Safety checker → Simplify: dose changed in 'Your medicines', rewriting") |
| **Your summary** | Safety banner (passed, or partial with fallback sections) + reading grade · **Read aloud / Stop** (browser speech, highlights the current bullet and word) · the four sections with a **"Where does this come from?"** toggle on every bullet (paper line, FDA label summary, term meaning, hospital-record entry) · fallback cards · questions for your doctor |
| **Home** | Ask bar · up-next medicines · shortcuts · schedule grid (morning / midday / evening / bedtime / as needed) with check marks from `dose.logged`, adherence ring, next-dose countdown |
| **Medicines** | New / Changed / Same / Stopped tags, the **Compared with your hospital record** table (medicine, dose on papers, dose in record, tag), dose-conflict flag |
| **Ask** | The question, the answer, and the **original papers** (numbered lines) with the source line highlighted. `ui.highlight` scrolls to and glows lines here |
| **Get help** | Each warning sign with who to contact (911, the ER, your doctor), one-tap call, and the same source toggle |
| **Voice rail** (right edge, always visible on desktop; a bottom sheet on phone) | Live `voice.event` feed: question → answer → source chips, and a "Listening through VoiceOS" pill. **This proves the integration on camera.** `ui.readAloud` highlights bullets in order |

Brand: the **HALO palette only** (README → Design). **No red or green**: warnings, dose conflicts and stopped medicines use Ink and Halo Lime `#EEF8B4` plus an alert icon and words ("Check dose", "Call 911"), never colour alone. Instrument Serif for display and questions, Geist for everything else. Big touch targets (it's used on a phone), Larger-text toggle, `prefers-reduced-motion`, and the rest of `ACCESSIBILITY.md`. Footer: "Prototype, not medical advice. Follow your care team."

---

## 8. Who does what (3 people)

Each person owns their own folders. Section 5 is how the pieces plug together.

| Person | Owns | Scope | Done when |
|---|---|---|---|
| **Ayaan** | **Frontend**: Figma, then `apps/web` | **10:00–11:00 design** in the Halo Figma file: add Add your papers (phone + desktop), Working on it, Your summary and the Voice rail next to the existing Home, Medicines, Ask and Get help. States: DB seeding, rescan, partial safety check / fallback, conflict, "ask your care team", server offline. **11:00 on:** build against `fixtures/record.json` and a fake WS event player, then switch to the real server | Photographing the sheet on a phone produces the summary; read-aloud highlights; a voice question animates the rail and glows the source line |
| **Dilan** | **Pipeline + API**: `apps/server` | Sections 5.2, 5.3 and 6: jobs, Scan, line numbering, Extract, Lookup (calls `packages/db`), Simplify, Safety checker + retries + fallback, Q&A, symptom match, doses, WebSocket, static serving of `apps/web/dist` | Every endpoint returns the right data for the heart-failure sheet; the safety check passes on all demo sheets in < 60 s |
| **Yusuf** | **VoiceOS + data + deploy**: `apps/mcp`, `packages/db`, `data/`, `railway.json` | VoiceOS install first (biggest risk). Then section 4: schemas, `seed.ts`, query module, demo-patient check, then Railway (service, volume at `/data`, variables, domain). Then section 5.4–5.5: point the 8 tools at the real server and Railway URL, `asr.vocabulary`, and the `read_summary` stretch. Then the demo script, rehearsals and the video | The three DBs are seeded on the Railway volume; speaking to VoiceOS returns a card **and** the web UI reacts; video recorded |

**Shared, first 30 minutes:** Dilan pushes the monorepo skeleton and `packages/shared/types.ts`; Dilan writes `fixtures/record.json` (a hand-built `DischargeRecord` for the heart-failure sheet) so Ayaan and Yusuf can build before the pipeline works. Yusuf pushes the `packages/db` function signatures (4.2) with stub returns so Dilan can code against them.

**Handoffs to watch:**
- Dilan ↔ Yusuf: `packages/db` functions (4.2) and the HTTP endpoints (5.2). The MCP tools only call HTTP and never import server code.
- Ayaan ↔ Dilan: WebSocket events (5.3), `/api/jobs`, `/api/status`. New fields are agreed in the PR.
- Ayaan ↔ Yusuf: what the voice rail shows per tool (`VoiceEvent`), and `ui.readAloud`.

**If someone finishes early:** Dilan takes PDF text-layer extraction in the browser; Ayaan takes the Larger-text toggle and a landing hero for the video; Yusuf takes `triggerReminder` dose reminders.

---

## 9. Timeline (hard checkpoints)

| Time | Ayaan (frontend) | Yusuf (VoiceOS + data + deploy) | Dilan (pipeline) |
|---|---|---|---|
| 10:00–10:30 | Figma: layout, Add your papers, Summary | Ask organisers (data reuse, VoiceOS help on site). **Hello-world tool installed in VoiceOS** | Skeleton, `types.ts`, `fixtures/record.json` |
| **10:30** | **Contracts frozen (section 5)** | | |
| 10:30–11:15 | Figma: Working on it, Voice rail, states | `packages/db` schemas + `seed.ts`; **start the drug seed running locally** (minutes); terms + Synthea; demo-patient check | Line numbering, Extract call, dose-on-line check |
| 11:15–12:00 | Build Add your papers + Summary on the fixture | `apps/mcp` (already built) installed in VoiceOS on the fixture, `verify.ts` green | Lookup on real DBs (record diff, conflict), `/api/jobs`, WS steps |
| **12:00** | **Checkpoint 1:** "What medicines am I on?" spoken to VoiceOS → list card in the notch; `findPatient` returns the heart-failure patient and the carvedilol conflict | | |
| 12:00–12:45 | Working on it + Home, Medicines, Ask views, real WS, highlight | **Deploy to Railway** (service, volume `/data`, variables, domain); confirm all 3 DBs seed on the volume | Simplify (parallel), Safety checker + retry + fallback, `/api/ask` |
| **12:45** | **Checkpoint 2 (MVP):** paste sheet → summary on the Railway URL; voice question → spoken answer + card + source line glows. **Yusuf records a backup take immediately** | | |
| 12:45–2:30 | Read-aloud, Get help, source panel, phone layout, states | Remaining tools on the Railway URL, `log_dose` confirmation, phrase tuning, demo script | Scan (photos), symptom match, doses, safety tests on all sheets |
| **2:30** | **Feature freeze.** Bugs, phrasing, polish only | | |
| 2:30–3:30 | Rehearse ×3 together. Yusuf records the video and a fallback take | | |
| 3:30–3:50 | README (setup, Railway, data sources and licences), submit by **3:50** | | |

---

## 10. Demo script (about 90 s)

1. "Going home from hospital, you get this." Hold up the printed heart-failure sheet. **Photograph it on a phone** at the Railway URL. The progress screen shows Scan → Extract → Lookup → Simplify → Safety checker, with one critique and rewrite in the activity feed.
2. The summary appears on the laptop too. Tap "Where does this come from?" on one bullet: the original line, plus the FDA label summary.
3. *"Hey, why was I in the hospital?"* → VoiceOS answers from the overview while the matching lines glow on screen.
4. *"What medicines am I on now?"* → list card with New / Changed / Stopped badges.
5. *"How much carvedilol do I take?"* → "Your papers say 12.5 mg, but your hospital record says 25 mg. Please check with your care team." "Check dose" badge; the comparison table row glows. **The safety story: the hospital record comes from our own database.**
6. *"I gained 3 pounds since yesterday. Is that bad?"* → "Your papers say to go to the emergency room or call 911 if you gain more than 2 lb in a day…", warning card.
7. *"I just took my carvedilol."* → confirmation card → Confirm → adherence ring fills on the phone.
8. Close: "Every answer comes from your own papers, checked before you hear it. VoiceOS reaches them through our own MCP server, running on Railway."

---

## 11. Risks and fallbacks

| Risk | Fallback |
|---|---|
| VoiceOS won't load the integration | Settings → Agent Mode → Integrations → **Install from folder**, then Reload. Else Settings → Custom Integrations → launch command `bun /abs/path/apps/mcp/server.ts`. Run `bunx @voiceos/integration-sdk validate` first. **Never write to stdout** in `apps/mcp`; log with `console.error`. Ask the VoiceOS team on site early |
| Railway deploy or volume problems | The whole stack runs on the laptop with `DB_DIR=./data/db` and `HALO_SERVER_URL=http://localhost:8787`. Seed locally at 10:30 regardless, so local is always ready. If the volume isn't writable, set `RAILWAY_RUN_UID=0` |
| Seeding is slow or openFDA rate-limits | Seed runs once and is kept on the volume. Use `OPENFDA_API_KEY`. Order `common_drugs.txt` so the demo drugs come first, and mark the DB usable as soon as they're in |
| Demo patient isn't in the Synthea sample | `data/demo_patients.json` is inserted by the seed (4.3), with carvedilol 25 mg |
| Pipeline too slow | Parallel Simplify calls, Lookup is pure SQL, preloaded sample at boot. The demo can use paste instead of photo |
| Photo OCR misreads a dose | Extract's dose-on-line check and the Safety checker both compare doses with the line text; mismatch → re-read or fallback |
| Wrong tool picked by voice | "Use when the user asks…" descriptions, 8 distinct tools, rehearsed phrases, drug names in `asr.vocabulary` |
| Card silently missing | Over-cap blocks are **dropped, not truncated**. Pre-trim: titles 60, list rows 6, row subtitles 72, stat values 20, keyValue 5 pairs; icons only from the allowlist. `verify.ts` fixtures catch this |
| Server unreachable from VoiceOS | Every tool catches fetch errors: "Halo isn't reachable right now. Check your internet connection and try again." (The current message assumes a local server; update it at deploy.) |
| Public URL | Synthetic data only. Optional `HALO_DEMO_KEY` header on MCP calls. No real patient data ever goes in |
| Merge hell | Each person owns their folders; contracts frozen at 10:30 |

---

## 12. Setup checklist (10:00)

- [ ] Organisers: reuse the old synthetic sheets, `medical_terms.csv` and `common_drugs.txt`? yes / no
- [ ] `NVIDIA_API_KEY` shared privately; `.env` in `.gitignore` in the first commit
- [ ] Railway project created, GitHub repo connected, **volume attached at `/data`**, `DB_DIR=/data` set
- [ ] Node 24 on every laptop; Bun on the demo laptop; VoiceOS installed and signed in there
- [ ] Demo laptop: Yusuf's · Demo phone: ______ · Video owner: Yusuf
- [ ] Ayaan has the Halo Figma file open on page "Halo"
- [x] `PLAN.md` (circle-to-ask) marked superseded

import "dotenv/config";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import express, { type RequestHandler } from "express";
import cors from "cors";
import type { Bullet, MedNotFound, Sample, ServerStatus, SummaryKey, VoiceEvent } from "@halo/shared";
import { DB_DIR, ROOT, save, stateFor } from "./store.js";
import { DEMO_USER, newCode, withUser } from "./users.js";
import { attachWs, broadcast } from "./ws.js";
import { hasKey, MODELS } from "./llm.js";
import { ask, CARE_TEAM } from "./qa.js";
import { checkSymptom } from "./symptoms.js";
import { adherence, dosesOn, makeDose, nextDose, today } from "./schedule.js";
import { lookupTerm } from "./terms.js";
import { localDate, TZ } from "./time.js";
import { jobOwner, jobs, startJob, type JobInput } from "./pipeline/run.js";
import { datedFollowUps, toIcs } from "./calendar.js";
import * as db from "@halo/db";
import { mountMcp } from "./mcp.js";

const PORT = Number(process.env.PORT ?? 8787);
const DEMO_KEY = process.env.HALO_DEMO_KEY ?? "";
const app = express();
app.use(cors());
app.use(express.json({ limit: "20mb" }));

const sample = (id: string, title: string, file: string): Sample => ({
  id,
  title,
  text: readFileSync(resolve(ROOT, "data/samples", file), "utf8"),
});
const SAMPLES: Sample[] = [
  sample("heart-failure", "Heart failure (Margaret Ellis)", "heart-failure.txt"),
  sample("copd", "COPD and pneumonia (Harold Brenner)", "copd.txt"),
];

const SUMMARY_KEYS: SummaryKey[] = ["stay", "meds", "home", "followups", "warnings", "questions"];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

/**
 * If HALO_DEMO_KEY is set, routes only VoiceOS calls must send `x-halo-key` (BUILD_PLAN 5.2).
 * Routes the web app also uses stay open, since the browser has no way to hold the key.
 */
const mcpOnly: RequestHandler = (req, res, next) => {
  if (!DEMO_KEY || req.get("x-halo-key") === DEMO_KEY) return next();
  res.status(401).json({ error: "bad_demo_key" });
};

const noRecord = (res: express.Response) => res.status(404).json({ error: "no_record" });

/** This request's user (see users.ts): their record and dose log. */
const S = (res: express.Response) => stateFor(res.locals.user);

// Every /api route knows its user: `x-halo-user` / `?u=` pairing code, or the shared demo user.
app.use("/api", withUser);

// ---- 5.2 ----

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.get("/api/status", (_req, res) => {
  const body: ServerStatus = {
    llm: hasKey(),
    dbs: db.status(),
    vision: hasKey() && Boolean(MODELS.vision),
  };
  res.json(body);
});

app.get("/api/samples", (_req, res) => res.json(SAMPLES));

// A new pairing code. The web app shows it; the same code goes into the Halo VoiceOS preference.
app.post("/api/pair", (_req, res) => res.json({ code: newCode() }));

// Section 6: the pipeline. Returns { id } at once; progress goes out over the WebSocket.
app.post("/api/jobs", (req, res) => {
  const b = req.body ?? {};
  let input: JobInput;
  if (typeof b.sample === "string") {
    const s = SAMPLES.find((x) => x.id === b.sample);
    if (!s) return res.status(404).json({ error: "unknown_sample", samples: SAMPLES.map((x) => x.id) });
    input = { sampleText: s.text, sampleId: s.id };
  } else if (Array.isArray(b.images) && b.images.length) {
    if (b.images.length > 10) return res.status(400).json({ error: "at most 10 pages" });
    input = { images: b.images.map(String) };
  } else if (typeof b.text === "string" && b.text.trim()) {
    input = { text: b.text };
  } else {
    return res.status(400).json({ error: "send { text }, { images } or { sample }" });
  }
  if (!hasKey()) return res.status(503).json({ error: "NVIDIA_API_KEY is not set on the server" });
  const user = res.locals.user;
  const id = startJob(input, user, (record) => {
    const st = stateFor(user);
    st.record = record;
    st.doses = []; // new papers, new dose log
    save(user);
    broadcast(user, { type: "discharge.ready", record });
  });
  res.json({ id });
});

app.get("/api/jobs/:id", (req, res) => {
  const job = jobOwner.get(req.params.id) === res.locals.user ? jobs.get(req.params.id) : undefined;
  if (!job) return res.status(404).json({ error: "not_found" });
  res.json(job);
});

app.get("/api/discharge", (_req, res) => res.json(S(res).record));

app.get("/api/summary/:section", mcpOnly, (req, res) => {
  const key = req.params.section as SummaryKey;
  const r = S(res).record;
  if (!SUMMARY_KEYS.includes(key)) return res.status(404).json({ error: "unknown_section", sections: SUMMARY_KEYS });
  if (!r) return noRecord(res);
  // `?readAloud=1` (the read_summary tool): the web app highlights each bullet as VoiceOS reads it.
  if (req.query.readAloud && key !== "questions") broadcast(res.locals.user, { type: "ui.readAloud", section: key });
  if (key === "warnings") return res.json(r.warnings);
  if (key === "questions") return res.json(r.questionsForDoctor);
  const section = r.sections.find((s) => s.key === key);
  if (section) return res.json(section.bullets satisfies Bullet[]);
  // Section failed the safety check: hand back the original lines so callers can say "ask your care team".
  const fallback = r.fallbacks.find((f) => f.key === key);
  res.json(fallback ? { fallback: true, original: fallback.original, says: CARE_TEAM } : []);
});

app.get("/api/meds", (req, res) => {
  const status = String(req.query.status ?? "all");
  const meds = S(res).record?.meds ?? [];
  res.json(status === "all" ? meds : meds.filter((m) => m.status === status));
});

app.get("/api/meds/:name", (req, res) => {
  const q = norm(req.params.name);
  const meds = S(res).record?.meds ?? [];
  // TODO(dilan): also match drug_aliases from packages/db (coreg -> carvedilol).
  // Loose matches must be unambiguous prefixes ("carv", "furosemide 40 mg"), never a fragment from
  // the middle of a name: log_dose trusts this, and "lol" must not become carvedilol.
  const keys = (m: (typeof meds)[number]) => [norm(m.name), norm(m.generic)];
  const loose = q.length >= 4 ? meds.filter((m) => keys(m).some((k) => k.startsWith(q) || q.startsWith(k))) : [];
  const hit = meds.find((m) => keys(m).includes(q)) ?? (loose.length === 1 ? loose[0] : undefined);
  if (hit) return res.json(hit);
  const body: MedNotFound = { error: "not_found", closeMatches: meds.map((m) => m.generic) };
  res.status(404).json(body);
});

const nowFrom = (q: unknown) => {
  const d = q ? new Date(String(q)) : new Date();
  return Number.isNaN(d.getTime()) ? new Date() : d;
};

app.get("/api/schedule/next", (req, res) => res.json(nextDose(S(res).record, S(res).doses, nowFrom(req.query.now))));

app.get("/api/schedule/today", (req, res) => res.json(today(S(res).record, S(res).doses, nowFrom(req.query.now))));

// Follow-up visits as dates, and as calendar files (Google / Apple / Outlook import .ics).
app.get("/api/followups", (_req, res) => {
  const rec = S(res).record;
  if (!rec) return noRecord(res);
  res.json(datedFollowUps(rec));
});

const sendIcs = (res: express.Response, filename: string, body: string) => {
  res.setHeader("Content-Type", "text/calendar; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(body);
};

app.get("/api/followups.ics", (_req, res) => {
  const rec = S(res).record;
  if (!rec) return noRecord(res);
  const { visits } = datedFollowUps(rec);
  if (!visits.length) return res.status(404).json({ error: "no_dated_followups" });
  sendIcs(res, "halo-follow-ups.ics", toIcs(rec, visits));
});

app.get("/api/followups/:id.ics", (req, res) => {
  const rec = S(res).record;
  if (!rec) return noRecord(res);
  const v = datedFollowUps(rec).visits.find((x) => x.id === req.params.id);
  if (!v) return res.status(404).json({ error: "not_found" });
  sendIcs(res, `halo-${v.id}.ics`, toIcs(rec, [v]));
});

app.get("/api/terms/:term", (req, res) => {
  const t = lookupTerm(S(res).record, req.params.term);
  if (t) return res.json(t);
  res.status(404).json({ error: "not_found" });
});

app.post("/api/ask", async (req, res) => {
  const question = String(req.body?.question ?? "").trim();
  if (!question) return res.status(400).json({ error: "question is required" });
  const rec = S(res).record;
  if (!rec) return noRecord(res);
  res.json(await ask(rec, question));
});

app.post("/api/warnings/check", mcpOnly, async (req, res) => {
  const symptom = String(req.body?.symptom ?? "").trim();
  if (!symptom) return res.status(400).json({ error: "symptom is required" });
  const rec = S(res).record;
  if (!rec) return noRecord(res);
  res.json(await checkSymptom(rec, symptom));
});

app.post("/api/doses", (req, res) => {
  const log = makeDose(S(res).record, req.body ?? {});
  if (typeof log === "string") return res.status(400).json({ error: log });
  S(res).doses.push(log);
  save(res.locals.user);
  const adh = adherence(S(res).record, S(res).doses, new Date(log.takenAt));
  broadcast(res.locals.user, { type: "dose.logged", log, adherence: adh });
  res.json({ log, adherence: adh });
});

// Not in 5.2, but apps/web calls it for today's check marks.
app.get("/api/doses", (req, res) => {
  const ymd = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date ?? "")) ? String(req.query.date) : localDate(new Date());
  res.json(dosesOn(S(res).doses, ymd));
});

app.post("/api/voice-event", mcpOnly, (req, res) => {
  const event: VoiceEvent = { ...req.body, id: randomUUID(), at: Date.now() };
  broadcast(res.locals.user, { type: "voice.event", event });
  if (event.sources?.length) broadcast(res.locals.user, { type: "ui.highlight", sources: event.sources });
  res.json({ ok: true });
});

app.use("/api", (_req, res) => res.status(404).json({ error: "unknown_route" }));

// VoiceOS connects here: https://<server>/mcp/<Halo code> (see mcp.ts).
mountMcp(app, { port: PORT, demoKey: DEMO_KEY });

// ---- The built web app (one Railway service serves everything, BUILD_PLAN 3) ----
const WEB_DIST = resolve(ROOT, "apps/web/dist");
if (existsSync(WEB_DIST)) {
  app.use(express.static(WEB_DIST));
  // Client-side routes fall back to index.html.
  app.get(/^\/(?!api\/|ws$).*/, (_req, res) => res.sendFile(resolve(WEB_DIST, "index.html")));
}

const server = createServer(app);
attachWs(server);
server.listen(PORT, () => {
  console.log(`Halo server on http://localhost:${PORT} (ws at /ws), demo record: ${stateFor(DEMO_USER).record?.id ?? "none"}, tz: ${TZ}`);
  if (existsSync(WEB_DIST)) console.log(`Serving the web app from ${WEB_DIST}`);
  if (!hasKey()) console.warn("NVIDIA_API_KEY not set: Nemotron calls (jobs, /api/ask) will fail until you add it to apps/server/.env");
  if (DEMO_KEY) console.log("HALO_DEMO_KEY set: VoiceOS-only routes require x-halo-key");
  seedInBackground();
});

/**
 * BUILD_PLAN 4.4: the Railway volume is only mounted at runtime, so seed any missing DB after listen()
 * (the healthcheck passes meanwhile). Later deploys find the DBs on the volume and skip this.
 * DB_RESEED=drugs|terms|hospital|all (comma-separated) rebuilds those; remove the variable afterwards.
 */
function seedInBackground() {
  db.openDbs(DB_DIR);
  const reseed = (process.env.DB_RESEED ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const force = reseed.includes("all") ? [...db.DB_KEYS] : db.DB_KEYS.filter((k) => reseed.includes(k));
  const log = (m: string) => console.log(`[db] ${m}`);
  (async () => {
    if (force.length) {
      await db.seedMissing({ dir: DB_DIR, only: force, force: true, log });
      force.forEach(db.reopen);
    }
    await db.seedMissing({ dir: DB_DIR, log });
    const s = db.status();
    log(db.DB_KEYS.map((k) => `${k}: ${s[k].ready ? `${s[k].rows} rows` : "NOT READY"}`).join(", "));
  })().catch((e) => console.error("[db] seed failed:", e));
}

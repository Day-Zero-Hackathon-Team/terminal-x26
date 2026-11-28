import "dotenv/config";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import express from "express";
import cors from "cors";
import type {
  Bullet,
  Med,
  MedNotFound,
  NextDose,
  Sample,
  ServerStatus,
  Slot,
  SummaryKey,
  VoiceEvent,
} from "@halo/shared";
import { ROOT, state } from "./store.js";
import { attachWs, broadcast } from "./ws.js";
import { hasKey, MODELS } from "./llm.js";

const PORT = Number(process.env.PORT ?? 8787);
const app = express();
app.use(cors());
app.use(express.json({ limit: "20mb" }));

const sample = (id: string, title: string, file: string): Sample => ({
  id,
  title,
  text: readFileSync(resolve(ROOT, "data/samples", file), "utf8"),
});
const SAMPLES: Sample[] = [sample("heart-failure", "Heart failure (Margaret Ellis)", "heart-failure.txt")];

// Slot clock times from BUILD_PLAN section 6, step 4.
const SLOT_TIMES: [Exclude<Slot, "as_needed">, string][] = [
  ["morning", "08:00"],
  ["midday", "13:00"],
  ["evening", "18:00"],
  ["bedtime", "21:00"],
];

const SUMMARY_KEYS: SummaryKey[] = ["stay", "meds", "home", "followups", "warnings", "questions"];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const activeMeds = () => (state.record?.meds ?? []).filter((m) => m.status !== "stopped");

// ---- 5.2 ----

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.get("/api/status", (_req, res) => {
  // TODO(dilan): swap the placeholder for packages/db status() once Yusuf pushes it.
  const notYet = { ready: false, rows: 0 };
  const body: ServerStatus = {
    llm: hasKey(),
    dbs: { drugs: notYet, terms: notYet, hospital: notYet },
    vision: hasKey() && Boolean(MODELS.vision),
  };
  res.json(body);
});

app.get("/api/samples", (_req, res) => res.json(SAMPLES));

app.post("/api/jobs", (_req, res) => {
  // TODO(dilan): Scan -> number lines -> Extract -> Lookup -> Simplify -> Safety (section 6).
  res.status(501).json({ error: "not_implemented" });
});

app.get("/api/jobs/:id", (_req, res) => res.status(404).json({ error: "not_found" }));

app.get("/api/discharge", (_req, res) => res.json(state.record));

app.get("/api/summary/:section", (req, res) => {
  const key = req.params.section as SummaryKey;
  const r = state.record;
  if (!SUMMARY_KEYS.includes(key)) return res.status(404).json({ error: "unknown_section", sections: SUMMARY_KEYS });
  if (!r) return res.status(404).json({ error: "no_record" });
  if (key === "warnings") return res.json(r.warnings);
  if (key === "questions") return res.json(r.questionsForDoctor);
  const section = r.sections.find((s) => s.key === key);
  if (section) return res.json(section.bullets satisfies Bullet[]);
  // Section failed the safety check: hand back the original lines so callers can say "ask your care team".
  const fallback = r.fallbacks.find((f) => f.key === key);
  res.json(fallback ? { fallback: true, original: fallback.original } : []);
});

app.get("/api/meds", (req, res) => {
  const status = String(req.query.status ?? "all");
  const meds = state.record?.meds ?? [];
  res.json(status === "all" ? meds : meds.filter((m) => m.status === status));
});

app.get("/api/meds/:name", (req, res) => {
  const q = norm(req.params.name);
  const meds = state.record?.meds ?? [];
  // TODO(dilan): also match drug_aliases from packages/db (coreg -> carvedilol).
  const hit =
    meds.find((m) => norm(m.name) === q || norm(m.generic) === q) ??
    meds.find((m) => norm(m.name).includes(q) || norm(m.generic).includes(q) || q.includes(norm(m.generic)));
  if (hit) return res.json(hit);
  const body: MedNotFound = { error: "not_found", closeMatches: meds.map((m) => m.generic) };
  res.status(404).json(body);
});

app.get("/api/schedule/next", (req, res) => {
  const now = req.query.now ? new Date(String(req.query.now)) : new Date();
  const meds = activeMeds();
  const today = now.toISOString().slice(0, 10);
  const takenToday = new Set(
    state.doses.filter((d) => d.takenAt.startsWith(today)).map((d) => `${d.generic}:${d.slot}`),
  );
  const at = (day: Date, hhmm: string) => {
    const d = new Date(day);
    const [h, m] = hhmm.split(":").map(Number);
    d.setHours(h, m, 0, 0);
    return d;
  };
  const overdue: Med[] = [];
  for (const [slot, hhmm] of SLOT_TIMES) {
    const due = at(now, hhmm);
    const slotMeds = meds.filter((m) => m.times.includes(slot));
    if (!slotMeds.length) continue;
    if (due <= now) {
      overdue.push(...slotMeds.filter((m) => !takenToday.has(`${m.generic}:${slot}`)));
      continue;
    }
    const body: NextDose = { slot, at: due.toISOString(), meds: slotMeds, overdue };
    return res.json(body);
  }
  // Past bedtime: next is tomorrow morning.
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const body: NextDose = {
    slot: "morning",
    at: at(tomorrow, "08:00").toISOString(),
    meds: meds.filter((m) => m.times.includes("morning")),
    overdue,
  };
  res.json(body);
});

app.post("/api/voice-event", (req, res) => {
  const event: VoiceEvent = { ...req.body, id: randomUUID(), at: Date.now() };
  broadcast({ type: "voice.event", event });
  if (event.sources?.length) broadcast({ type: "ui.highlight", sources: event.sources });
  res.json({ ok: true });
});

// Not built yet. Stubbed so callers get a clear 501 instead of a 404.
for (const [method, path] of [
  ["get", "/api/schedule/today"],
  ["get", "/api/terms/:term"],
  ["post", "/api/ask"],
  ["post", "/api/warnings/check"],
  ["post", "/api/doses"],
  ["get", "/api/doses"], // not in 5.2, but apps/web calls it for today's check marks
] as const) {
  app[method](path, (_req, res) => res.status(501).json({ error: "not_implemented" }));
}

const server = createServer(app);
attachWs(server);
server.listen(PORT, () => {
  console.log(`Halo server on http://localhost:${PORT} (ws at /ws), record: ${state.record?.id ?? "none"}`);
  if (!hasKey()) console.warn("NVIDIA_API_KEY not set: Nemotron calls (jobs, /api/ask) will fail until you add it to apps/server/.env");
});

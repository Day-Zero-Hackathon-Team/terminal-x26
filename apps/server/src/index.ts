import "dotenv/config";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import express from "express";
import cors from "cors";
import type { Med, MedNotFound, NextDose, SampleInfo, Slot, VoiceEvent } from "@dayone/shared";
import { state } from "./store.js";
import { attachWs, broadcast } from "./ws.js";
import { hasKey, MODELS } from "./llm.js";

const PORT = Number(process.env.PORT ?? 8787);
const app = express();
app.use(cors());
app.use(express.json({ limit: "20mb" }));

const SAMPLES: SampleInfo[] = [{ id: "heart-failure", title: "Heart failure (Margaret Ellis)" }];

// Slot clock times from BUILD_PLAN section 5.
const SLOT_TIMES: [Exclude<Slot, "as_needed">, string][] = [
  ["morning", "08:00"],
  ["midday", "13:00"],
  ["evening", "18:00"],
  ["bedtime", "21:00"],
];

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const activeMeds = () => (state.record?.meds ?? []).filter((m) => m.status !== "stopped");

app.get("/api/health", (_req, res) =>
  res.json({ ok: true, record: state.record?.id ?? null, nemotron: hasKey() ? MODELS : "no NVIDIA_API_KEY" }),
);

app.get("/api/discharge", (_req, res) => res.json(state.record));

app.post("/api/discharge", (_req, res) => {
  // TODO(dilan): line numbering -> Nemotron extraction -> enrichment -> safety check (section 5).
  res.status(501).json({ error: "not_implemented" });
});

app.get("/api/samples", (_req, res) => res.json(SAMPLES));

app.get("/api/meds", (req, res) => {
  const status = String(req.query.status ?? "all");
  const meds = state.record?.meds ?? [];
  res.json(status === "all" ? meds : meds.filter((m) => m.status === status));
});

app.get("/api/meds/:name", (req, res) => {
  const q = norm(req.params.name);
  const meds = state.record?.meds ?? [];
  const hit = meds.find((m) => norm(m.name) === q || norm(m.generic) === q)
    ?? meds.find((m) => norm(m.name).includes(q) || norm(m.generic).includes(q) || q.includes(norm(m.generic)));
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
  ["get", "/api/doses"],
] as const) {
  app[method](path, (_req, res) => res.status(501).json({ error: "not_implemented" }));
}

const server = createServer(app);
attachWs(server);
server.listen(PORT, () => {
  console.log(`Day One server on http://localhost:${PORT} (ws at /ws), record: ${state.record?.id ?? "none"}`);
  if (!hasKey()) console.warn("NVIDIA_API_KEY not set: Nemotron calls (ingest, /api/ask) will fail until you add it to apps/server/.env");
});

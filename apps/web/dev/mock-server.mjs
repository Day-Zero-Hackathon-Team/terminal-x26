// Dev-only stand-in for apps/server, speaking the BUILD_PLAN §5.2 / §5.3 contract with the bundled fixture.
// Lets the web app (and apps/mcp) exercise the real HTTP + WebSocket paths before the pipeline exists.
//   npm run mock            → http://localhost:8787 , ws://localhost:8787/ws
//   POST /dev/emit {event}  → broadcast any WsEvent (handy for rehearsing ui.readAloud, job.rescan, …)
// Not part of the product. Never deploy this.
import http from "node:http";
import { readFileSync } from "node:fs";
import { WebSocketServer } from "ws";

const PORT = Number(process.env.PORT ?? 8787);
const fixture = JSON.parse(readFileSync(new URL("../src/fixtures/record.json", import.meta.url)));
const partial = JSON.parse(readFileSync(new URL("../src/fixtures/record.partial.json", import.meta.url)));
const sampleText = fixture.lines.map((l) => l.text).join("\n");

let current = process.env.MOCK_EMPTY ? null : fixture;
let doses = [];
let jobs = new Map();

const clients = new Set();
const send = (event) => {
  const s = JSON.stringify(event);
  for (const c of clients) if (c.readyState === 1) c.send(s);
};

const SLOT_ORDER = ["morning", "midday", "evening", "bedtime"];
const adherence = () => {
  if (!current) return { taken: 0, due: 0 };
  let due = 0, taken = 0;
  for (const m of current.meds) if (m.status !== "stopped") for (const t of m.times) if (t !== "as_needed") {
    due++;
    if (doses.some((d) => d.generic === m.generic && d.slot === t)) taken++;
  }
  return { taken, due };
};

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function runJob(id, body) {
  const step = (agent, status, detail) => send({ type: "job.step", jobId: id, step: { agent, status, detail } });
  const msg = (from, to, kind, text) => send({ type: "job.message", jobId: id, msg: { at: Date.now(), from, to, kind, text } });
  const photos = Array.isArray(body.images);
  if (photos) {
    step("scan", "running", `Reading ${body.images.length} page(s)`);
    await wait(600);
    if (body.images.length >= 2 && process.env.MOCK_RESCAN) {
      send({ type: "job.rescan", jobId: id, pages: [{ page: 2, problem: "blurry" }] });
      step("scan", "failed", "Page 2 is blurry");
      jobs.set(id, { status: "rescan" });
      return;
    }
    step("scan", "done", `${body.images.length} page(s) read`);
  } else step("scan", "done", "Not needed for typed text");
  step("extract", "running"); await wait(500);
  msg("Extract", "Lookup", "handoff", "7 medicines, 6 warning signs, 2 visits"); step("extract", "done");
  step("lookup", "running"); await wait(400);
  msg("Lookup", "Simplify", "handoff", "Carvedilol differs from the hospital record (25 mg)"); step("lookup", "done");
  step("simplify", "running"); await wait(500); step("simplify", "done");
  step("safety", "running"); await wait(400);
  msg("Safety checker", "Simplify", "critique", "‘Drink less water’ changes the meaning of ‘fluid limit 2 L per day’. Rewrite it as written.");
  step("simplify", "running", "Revision 1"); await wait(500); step("simplify", "done", "Revision 1");
  msg("Safety checker", "Save", "handoff", "All sections pass · reading grade 6");
  step("safety", "done");
  current = body.sample === "partial" ? partial : fixture;
  doses = [];
  jobs.set(id, { status: "done", record: current });
  send({ type: "discharge.ready", record: current });
}

const json = (res, code, body) => {
  res.writeHead(code, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, x-halo-key" });
  res.end(body === undefined ? "" : JSON.stringify(body));
};
const read = (req) => new Promise((r) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => r(b ? JSON.parse(b) : {})); });

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  if (req.method === "OPTIONS") return json(res, 204);
  if (p === "/api/health") return json(res, 200, { ok: true });
  if (p === "/api/status") return json(res, 200, { claude: true, vision: true, dbs: { drugs: { ready: true, rows: 220 }, terms: { ready: true, rows: 198 }, hospital: { ready: !process.env.MOCK_SEEDING, rows: 1180 } } });
  if (p === "/api/samples") return json(res, 200, [{ id: "heart-failure", title: "Heart failure", text: sampleText }, { id: "partial", title: "Heart failure (partial check)", text: "" }]);
  if (p === "/api/discharge" && req.method === "GET") return current ? json(res, 200, current) : json(res, 404, { error: "none" });
  if (p === "/api/jobs" && req.method === "POST") {
    const body = await read(req);
    const id = `job-${Date.now()}`;
    jobs.set(id, { status: "running" });
    json(res, 200, { id });
    runJob(id, body);
    return;
  }
  if (p.startsWith("/api/jobs/")) return json(res, 200, jobs.get(p.split("/").pop()) ?? { status: "unknown" });
  if (p === "/api/schedule/today") {
    if (!current) return json(res, 200, []);
    return json(res, 200, [...SLOT_ORDER, "as_needed"].map((slot) => ({
      slot,
      meds: current.meds.filter((m) => m.status !== "stopped" && m.times.includes(slot)).map((m) => {
        const d = doses.find((x) => x.generic === m.generic && x.slot === slot);
        return { med: m, taken: !!d, takenAt: d?.takenAt };
      }),
    })));
  }
  if (p === "/api/doses" && req.method === "POST") {
    const b = await read(req);
    const log = { id: `dose-${Date.now()}`, generic: b.generic, slot: b.slot ?? "morning", takenAt: b.takenAt ?? new Date().toISOString() };
    doses = [...doses.filter((d) => !(d.generic === log.generic && d.slot === log.slot)), log];
    const out = { log, adherence: adherence() };
    send({ type: "dose.logged", ...out });
    return json(res, 200, out);
  }
  if (p === "/api/ask" && req.method === "POST") {
    const { question = "" } = await read(req);
    const q = question.toLowerCase();
    const hit = current?.lines.find((l) => q.split(/\W+/).some((w) => w.length > 4 && l.text.toLowerCase().includes(w)));
    const out = hit
      ? { answered: true, answer: `Your papers say: “${hit.text}”`, sources: [hit.id] }
      : { answered: false, answer: "Your papers don't say. Please ask your care team.", sources: [] };
    return json(res, 200, out);
  }
  if (p === "/api/voice-event" && req.method === "POST") {
    const b = await read(req);
    const event = { id: `v-${Date.now()}`, at: Date.now(), sources: [], ...b };
    send({ type: "voice.event", event });
    if (event.sources.length) send({ type: "ui.highlight", sources: event.sources });
    return json(res, 200, { ok: true });
  }
  if (p === "/dev/emit" && req.method === "POST") {
    const { event } = await read(req);
    send(event);
    return json(res, 200, { ok: true });
  }
  json(res, 404, { error: "not_found" });
});

const wss = new WebSocketServer({ server, path: "/ws" });
wss.on("connection", (ws) => {
  clients.add(ws);
  ws.on("close", () => clients.delete(ws));
});
server.listen(PORT, () => console.log(`mock halo server on http://localhost:${PORT} (ws /ws)`));

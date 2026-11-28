import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import fixtureJson from "./fixtures/record.json";
import partialJson from "./fixtures/record.partial.json";
import { api, HttpError, type JobInput } from "./lib/api";
import { connectWs, type WsStatus } from "./lib/ws";
import { normalizeRecord } from "./lib/normalize";
import { adherence as computeAdherence } from "./lib/schedule";
import type {
  Adherence, Agent, AgentMsg, AskResult, DischargeRecord, DoseLog, JobStep, ReadAloudKey, Rescan,
  ServerStatus, Slot, SourceId, VoiceEvent, WsEvent,
} from "./types";

const params = new URLSearchParams(location.search);
/** Bundled synthetic sheet, used when the server is offline. `?partial=1` shows the fallback state. */
export const FIXTURE = normalizeRecord(params.has("partial") ? partialJson : fixtureJson);

export type TextSize = "100" | "125" | "150" | "200";
export const AGENTS: Agent[] = ["scan", "extract", "lookup", "simplify", "safety"];

export type Job = {
  id: string;
  steps: Record<Agent, JobStep>;
  messages: AgentMsg[];
  rescan: Rescan[];
  error?: string;
  photos: boolean;
};

type Reading = { section: ReadAloudKey; index: number; by: "voice" | "browser" };
type LastAsk = { question: string; pending: boolean; result?: AskResult; at: number };

type State = {
  record: DischargeRecord | null;
  booting: boolean;
  offline: boolean; // server unreachable → bundled sample
  demo: boolean; // ?demo=1 scripted playback, labelled "not live"
  ws: WsStatus;
  status: ServerStatus | null;
  job: Job | null;
  highlight: SourceId[];
  highlightAt: number;
  sheetOpen: boolean;
  voice: VoiceEvent[];
  doses: DoseLog[];
  /** The server refused a dose (e.g. the medicine isn't active on these papers). */
  doseError: string | null;
  reading: Reading | null;
  lastAsk: LastAsk | null;
  textSize: TextSize;
  navTo: string | null;
};

type Action =
  | { type: "booted"; record: DischargeRecord | null; offline: boolean; doses?: DoseLog[]; status?: ServerStatus | null }
  | { type: "jobStart"; id: string; photos: boolean }
  | { type: "jobStep"; jobId: string; step: JobStep }
  | { type: "jobMsg"; jobId: string; msg: AgentMsg }
  | { type: "jobRescan"; jobId: string; pages: Rescan[] }
  | { type: "jobError"; error: string }
  | { type: "ready"; record: DischargeRecord }
  | { type: "highlight"; sources: SourceId[] }
  | { type: "sheet"; open: boolean }
  | { type: "voice"; event: VoiceEvent }
  | { type: "dose"; log: DoseLog }
  | { type: "doseError"; error: string | null }
  | { type: "ws"; status: WsStatus }
  | { type: "status"; status: ServerStatus | null }
  | { type: "reading"; reading: Reading | null }
  | { type: "ask"; ask: LastAsk }
  | { type: "textSize"; size: TextSize }
  | { type: "navigate"; to: string | null };

const savedSize = (): TextSize => {
  try {
    const v = localStorage.getItem("halo.textSize");
    return v === "125" || v === "150" || v === "200" ? v : "100";
  } catch {
    return "100";
  }
};

const freshSteps = (photos: boolean): Record<Agent, JobStep> =>
  Object.fromEntries(
    AGENTS.map((a) => [a, a === "scan" && !photos ? { agent: a, status: "done", detail: "Not needed for typed text" } : { agent: a, status: "waiting" }]),
  ) as Record<Agent, JobStep>;

const initial: State = {
  record: null,
  booting: true,
  offline: false,
  demo: params.has("demo"),
  ws: "connecting",
  status: null,
  job: null,
  highlight: [],
  highlightAt: 0,
  sheetOpen: false,
  voice: [],
  doses: [],
  doseError: null,
  reading: null,
  lastAsk: null,
  textSize: savedSize(),
  navTo: null,
};

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "booted":
      return { ...s, booting: false, record: a.record, offline: a.offline, doses: a.doses ?? s.doses, status: a.status ?? s.status };
    case "jobStart": {
      // Events for this job may arrive before the POST /api/jobs response: keep them.
      const early = s.job?.id === a.id ? s.job : null;
      const steps = { ...freshSteps(a.photos), ...(early ? early.steps : {}) };
      return { ...s, job: { id: a.id, steps, messages: early?.messages ?? [], rescan: early?.rescan ?? [], photos: a.photos }, navTo: "/working" };
    }
    case "jobStep": {
      const job = s.job && s.job.id === a.jobId ? s.job : { id: a.jobId, steps: freshSteps(true), messages: [], rescan: [], photos: true };
      return { ...s, job: { ...job, steps: { ...job.steps, [a.step.agent]: a.step } } };
    }
    case "jobMsg": {
      const job = s.job && s.job.id === a.jobId ? s.job : { id: a.jobId, steps: freshSteps(true), messages: [], rescan: [], photos: true };
      return { ...s, job: { ...job, messages: [...job.messages, a.msg].slice(-40) } };
    }
    case "jobRescan":
      return s.job ? { ...s, job: { ...s.job, rescan: a.pages } } : s;
    case "jobError":
      return s.job ? { ...s, job: { ...s.job, error: a.error } } : s;
    case "ready":
      return { ...s, record: a.record, doses: [], doseError: null, highlight: [], job: s.job && { ...s.job, steps: markAllDone(s.job.steps) } };
    case "highlight":
      return { ...s, highlight: a.sources, highlightAt: Date.now(), sheetOpen: a.sources.some((x) => /^p\d+:L/.test(x)) ? true : s.sheetOpen };
    case "sheet":
      return { ...s, sheetOpen: a.open };
    case "voice":
      if (s.voice.some((v) => v.id === a.event.id)) return s;
      return { ...s, voice: [a.event, ...s.voice].slice(0, 30) };
    case "dose":
      return { ...s, doseError: null, doses: [...s.doses.filter((d) => !(d.generic === a.log.generic && d.slot === a.log.slot)), a.log] };
    case "doseError":
      return { ...s, doseError: a.error };
    case "ws":
      return { ...s, ws: a.status };
    case "status":
      return { ...s, status: a.status };
    case "reading":
      return { ...s, reading: a.reading };
    case "ask":
      return { ...s, lastAsk: a.ask };
    case "textSize":
      return { ...s, textSize: a.size };
    case "navigate":
      return { ...s, navTo: a.to };
  }
}

const markAllDone = (steps: Record<Agent, JobStep>) =>
  Object.fromEntries(Object.entries(steps).map(([k, v]) => [k, v.status === "failed" ? v : { ...v, status: "done" }])) as Record<Agent, JobStep>;

type Ctx = State & {
  dispatch: React.Dispatch<Action>;
  startJob: (input: JobInput) => Promise<void>;
  logDose: (generic: string, slot: Slot) => Promise<void>;
  ask: (question: string) => Promise<void>;
  showSources: (sources: SourceId[]) => void;
  adherence: Adherence;
  live: boolean;
};

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial);
  const ref = useRef(state);
  ref.current = state;

  const handle = useCallback((e: WsEvent) => {
    switch (e.type) {
      case "job.step":
        return dispatch({ type: "jobStep", jobId: e.jobId, step: e.step });
      case "job.message":
        return dispatch({ type: "jobMsg", jobId: e.jobId, msg: e.msg });
      case "job.rescan":
        return dispatch({ type: "jobRescan", jobId: e.jobId, pages: e.pages });
      case "discharge.ready":
        dispatch({ type: "ready", record: e.record });
        return finishJob(dispatch, !!ref.current.job);
      case "voice.event":
        dispatch({ type: "voice", event: e.event });
        if (e.event.sources.length) dispatch({ type: "highlight", sources: e.event.sources });
        return;
      case "ui.highlight":
        return dispatch({ type: "highlight", sources: e.sources });
      case "ui.navigate": {
        // "sheet" opens the papers panel where you are, instead of a separate page.
        if (e.view === "sheet") return dispatch({ type: "sheet", open: true });
        const to = { summary: "/summary", meds: "/medicines", today: "/home" }[e.view];
        return dispatch({ type: "navigate", to });
      }
      case "ui.readAloud":
        dispatch({ type: "navigate", to: e.section === "warnings" ? "/help" : "/summary" });
        return dispatch({ type: "reading", reading: { section: e.section, index: 0, by: "voice" } });
      case "dose.logged":
        return dispatch({ type: "dose", log: e.log });
    }
  }, []);

  // Boot: current record + doses + status. Server unreachable → offline with the bundled sample.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const record = await api.discharge();
        const [doses, status] = await Promise.all([record ? api.takenToday() : Promise.resolve([]), api.status().catch(() => null)]);
        if (!cancelled) dispatch({ type: "booted", record, offline: false, doses, status });
      } catch {
        if (!cancelled) dispatch({ type: "booted", record: FIXTURE, offline: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // DB seeding takes minutes on a fresh Railway volume: poll status until all are ready.
  useEffect(() => {
    if (state.offline || state.booting) return;
    const dbs = state.status?.dbs;
    const allReady = dbs && Object.values(dbs).every((d) => d?.ready);
    if (allReady) return;
    const t = setInterval(() => api.status().then((s) => dispatch({ type: "status", status: s })).catch(() => {}), 10_000);
    return () => clearInterval(t);
  }, [state.offline, state.booting, state.status]);

  useEffect(() => connectWs(handle, (status) => dispatch({ type: "ws", status })), [handle]);

  // ?demo=1: scripted playback for rehearsal only (header says "Demo playback (not live)").
  useEffect(() => {
    if (!state.demo || state.booting) return;
    let stop = () => {};
    import("./lib/demo").then(({ playDemo }) => {
      stop = playDemo(handle);
    });
    return () => stop();
  }, [state.demo, state.booting, handle]);

  // VoiceOS is reading a section (ui.readAloud): step the highlight through its bullets at speaking pace.
  useEffect(() => {
    const r = state.reading;
    if (!r || r.by !== "voice" || !state.record) return;
    const texts = sectionTexts(state.record, r.section);
    if (r.index >= texts.length) {
      dispatch({ type: "reading", reading: null });
      return;
    }
    const words = texts[r.index].split(/\s+/).length;
    const t = setTimeout(() => dispatch({ type: "reading", reading: { ...r, index: r.index + 1 } }), Math.max(1800, words * 380));
    return () => clearTimeout(t);
  }, [state.reading, state.record]);

  useEffect(() => {
    document.documentElement.dataset.text = state.textSize;
    try {
      localStorage.setItem("halo.textSize", state.textSize);
    } catch {
      /* private mode */
    }
  }, [state.textSize]);

  const startJob = useCallback(async (input: JobInput) => {
    const photos = "images" in input;
    if (ref.current.offline) return simulateJob(dispatch, photos);
    try {
      const res = await api.startJob(input);
      if ("record" in res) {
        // Older server: no jobs endpoint, the record comes straight back.
        dispatch({ type: "jobStart", id: "legacy", photos });
        dispatch({ type: "ready", record: res.record });
        finishJob(dispatch, true);
      } else {
        dispatch({ type: "jobStart", id: res.id, photos });
      }
    } catch (err) {
      dispatch({ type: "jobStart", id: "failed", photos });
      dispatch({ type: "jobError", error: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  const logDose = useCallback(async (generic: string, slot: Slot) => {
    const local: DoseLog = { id: `local-${Date.now()}`, generic, slot, takenAt: new Date().toISOString() };
    if (ref.current.offline) return dispatch({ type: "dose", log: local });
    try {
      const { log } = await api.logDose(generic, slot);
      dispatch({ type: "dose", log });
    } catch (err) {
      // Only a lost connection is kept locally. A refusal from the server is shown, never marked as taken.
      if (err instanceof HttpError) {
        dispatch({ type: "doseError", error: `Not logged: ${err.detail ?? "the server refused this dose"}. Please check with your care team.` });
      } else {
        dispatch({ type: "dose", log: local });
      }
    }
  }, []);

  const ask = useCallback(async (question: string) => {
    const at = Date.now();
    dispatch({ type: "ask", ask: { question, pending: true, at } });
    dispatch({ type: "navigate", to: "/ask" });
    let result: AskResult;
    if (ref.current.offline) {
      result = { answered: false, answer: "The Halo server is offline, so I can't check your papers right now. Please ask your care team.", sources: [] };
    } else {
      try {
        result = await api.ask(question);
      } catch {
        result = { answered: false, answer: "I couldn't check your papers in time. Please try again.", sources: [] };
      }
    }
    dispatch({ type: "ask", ask: { question, pending: false, result, at } });
    if (result.sources.length) dispatch({ type: "highlight", sources: result.sources });
  }, []);

  const showSources = useCallback((sources: SourceId[]) => dispatch({ type: "highlight", sources }), []);

  const adherence = useMemo(
    () => (state.record ? computeAdherence(state.record.meds, state.doses) : { taken: 0, due: 0 }),
    [state.record, state.doses],
  );

  const value = useMemo<Ctx>(
    () => ({ ...state, dispatch, startJob, logDose, ask, showSources, adherence, live: state.ws === "open" && !state.offline }),
    [state, startJob, logDose, ask, showSources, adherence],
  );
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useStore outside StoreProvider");
  return ctx;
}

/** The texts read aloud for a section, in order (shared by browser read-aloud and VoiceOS readAloud). */
export function sectionTexts(record: DischargeRecord, key: ReadAloudKey): string[] {
  if (key === "warnings") return record.warnings.map((w) => w.text);
  if (key === "questions") return record.questionsForDoctor;
  const s = record.sections.find((x) => x.key === key);
  if (s) return s.bullets.map((b) => b.text);
  const f = record.fallbacks.find((x) => x.key === key);
  return f ? f.original.map((l) => l.text) : [];
}

/** Offline: walk the same five steps locally so the Working screen can still be shown, then load the sample. */
async function simulateJob(dispatch: React.Dispatch<Action>, photos: boolean) {
  const id = "offline";
  dispatch({ type: "jobStart", id, photos });
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const step = (agent: Agent, status: JobStep["status"], detail?: string) =>
    dispatch({ type: "jobStep", jobId: id, step: { agent, status, detail } });
  const msg = (from: string, to: string, kind: AgentMsg["kind"], text: string) =>
    dispatch({ type: "jobMsg", jobId: id, msg: { at: Date.now(), from, to, kind, text } });
  if (photos) {
    step("scan", "running", "Reading your photos");
    await wait(700);
    step("scan", "done", "2 pages read");
  }
  for (const [agent, detail] of [["extract", "Finding medicines, warnings and visits"], ["lookup", "Checking drug labels and your hospital record"], ["simplify", "Writing it in plain words"]] as const) {
    step(agent, "running", detail);
    if (agent !== "extract") msg(agent === "lookup" ? "Extract" : "Lookup", cap(agent), "handoff", agent === "lookup" ? "7 medicines, 6 warning signs" : "Carvedilol differs from the hospital record");
    await wait(650);
    step(agent, "done");
  }
  step("safety", "running", "Comparing every bullet with its line");
  await wait(500);
  msg("Safety checker", "Simplify", "critique", "Fluid limit reads like a suggestion in 'What to do at home'. Rewrite it as written.");
  step("simplify", "running", "Revision 1");
  await wait(600);
  step("simplify", "done", "Revision 1");
  msg("Safety checker", "Save", "handoff", "All sections pass · reading grade 6");
  step("safety", "done");
  await wait(400);
  dispatch({ type: "ready", record: FIXTURE });
  finishJob(dispatch, true);
}

/** After a job: leave "all done" on screen for a moment, then open the summary. */
function finishJob(dispatch: React.Dispatch<Action>, hadJob: boolean) {
  if (hadJob) setTimeout(() => dispatch({ type: "navigate", to: "/summary" }), 1500);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

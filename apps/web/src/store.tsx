import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, type ReactNode } from "react";
import fixture from "./fixtures/record.dev.json";
import { api, type LoadInput } from "./lib/api";
import { connectWs, type WsStatus } from "./lib/ws";
import { adherence as computeAdherence, todayKey } from "./lib/schedule";
import type { Adherence, DischargeRecord, DoseLog, ProgressStep, Slot, SourceId, View, VoiceEvent, WsEvent } from "./types";

export const FIXTURE = fixture as DischargeRecord;

export type TextSize = "100" | "125" | "150" | "200";

type State = {
  record: DischargeRecord | null;
  booting: boolean;
  loading: { step: ProgressStep; detail?: string } | null;
  loadError: string | null;
  view: View;
  sheetOpen: boolean;
  highlight: SourceId[];
  highlightAt: number;
  voice: VoiceEvent[];
  doses: DoseLog[];
  serverAdherence: Adherence | null;
  ws: WsStatus;
  offline: boolean; // server unreachable → using the bundled sample
  demo: boolean; // ?demo=1 scripted playback (never presented as live)
  textSize: TextSize;
  focusSection: string | null;
};

type Action =
  | { type: "booted"; record: DischargeRecord | null; offline: boolean; doses?: DoseLog[] }
  | { type: "loading"; step: ProgressStep; detail?: string }
  | { type: "loadFailed"; error: string }
  | { type: "ready"; record: DischargeRecord }
  | { type: "reset" }
  | { type: "view"; view: View; focus?: string }
  | { type: "sheet"; open: boolean }
  | { type: "highlight"; sources: SourceId[] }
  | { type: "voice"; event: VoiceEvent }
  | { type: "dose"; log: DoseLog; adherence?: Adherence }
  | { type: "ws"; status: WsStatus }
  | { type: "textSize"; size: TextSize };

const savedSize = (): TextSize => {
  try {
    const v = localStorage.getItem("halo.textSize");
    return v === "125" || v === "150" || v === "200" ? v : "100";
  } catch {
    return "100";
  }
};

const initial: State = {
  record: null,
  booting: true,
  loading: null,
  loadError: null,
  view: "summary",
  sheetOpen: false,
  highlight: [],
  highlightAt: 0,
  voice: [],
  doses: [],
  serverAdherence: null,
  ws: "connecting",
  offline: false,
  demo: new URLSearchParams(location.search).has("demo"),
  textSize: savedSize(),
  focusSection: null,
};

function reducer(s: State, a: Action): State {
  switch (a.type) {
    case "booted":
      return { ...s, booting: false, record: a.record, offline: a.offline, doses: a.doses ?? s.doses };
    case "loading":
      return { ...s, loading: { step: a.step, detail: a.detail }, loadError: null };
    case "loadFailed":
      return { ...s, loading: null, loadError: a.error };
    case "ready":
      return { ...s, record: a.record, loading: null, loadError: null, view: "summary", highlight: [] };
    case "reset":
      return { ...s, record: null, loading: null, highlight: [], sheetOpen: false };
    case "view":
      return { ...s, view: a.view, focusSection: a.focus ?? null };
    case "sheet":
      return { ...s, sheetOpen: a.open };
    case "highlight":
      return { ...s, highlight: a.sources, highlightAt: Date.now(), sheetOpen: a.sources.length ? true : s.sheetOpen };
    case "voice":
      if (s.voice.some((v) => v.id === a.event.id)) return s;
      return { ...s, voice: [a.event, ...s.voice].slice(0, 30) };
    case "dose": {
      const doses = [...s.doses.filter((d) => !(d.generic === a.log.generic && d.slot === a.log.slot)), a.log];
      return { ...s, doses, serverAdherence: a.adherence ?? s.serverAdherence };
    }
    case "ws":
      return { ...s, ws: a.status };
    case "textSize":
      return { ...s, textSize: a.size };
  }
}

type Ctx = State & {
  dispatch: React.Dispatch<Action>;
  load: (input: LoadInput) => Promise<void>;
  logDose: (generic: string, slot: Slot) => Promise<void>;
  showSources: (sources: SourceId[]) => void;
  adherence: Adherence;
};

const StoreCtx = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initial);
  const stateRef = useRef(state);
  stateRef.current = state;

  const handle = useCallback((e: WsEvent) => {
    switch (e.type) {
      case "discharge.progress":
        return dispatch({ type: "loading", step: e.step, detail: e.detail });
      case "discharge.ready":
        return dispatch({ type: "ready", record: e.record });
      case "voice.event":
        dispatch({ type: "voice", event: e.event });
        if (e.event.sources.length) dispatch({ type: "highlight", sources: e.event.sources });
        return;
      case "ui.highlight":
        return dispatch({ type: "highlight", sources: e.sources });
      case "ui.navigate":
        if (e.view === "sheet") return dispatch({ type: "sheet", open: true });
        if (e.view === "schedule") return dispatch({ type: "view", view: "today" });
        return dispatch({ type: "view", view: "summary", focus: e.view === "meds" ? "medicines" : undefined });
      case "dose.logged":
        return dispatch({ type: "dose", log: e.log, adherence: e.adherence });
    }
  }, []);

  // Boot: ask the server for the current record. If it isn't running, fall back to the sample so the UI still works.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const record = await api.getDischarge();
        const doses = record ? await api.getDoses(todayKey()).catch(() => []) : [];
        if (!cancelled) dispatch({ type: "booted", record, offline: false, doses });
      } catch {
        if (!cancelled) dispatch({ type: "booted", record: null, offline: true });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Live events from the server (VoiceOS tool calls arrive here).
  useEffect(() => connectWs(handle, (status) => dispatch({ type: "ws", status })), [handle]);

  // ?demo=1: scripted playback for rehearsal only. Clearly labelled in the UI, never shown as live.
  useEffect(() => {
    if (!state.demo || !state.record) return;
    let stop = () => {};
    import("./lib/demo").then(({ playDemo }) => {
      stop = playDemo(handle);
    });
    return () => stop();
  }, [state.demo, state.record, handle]);

  useEffect(() => {
    document.documentElement.dataset.text = state.textSize;
    try {
      localStorage.setItem("halo.textSize", state.textSize);
    } catch {
      /* private mode */
    }
  }, [state.textSize]);

  const load = useCallback(async (input: LoadInput) => {
    dispatch({ type: "loading", step: "reading" });
    if (stateRef.current.offline) {
      // Offline fallback: walk the same steps locally, then show the bundled sample.
      for (const step of ["extracting", "checking"] as const) {
        await new Promise((r) => setTimeout(r, 700));
        dispatch({ type: "loading", step });
      }
      await new Promise((r) => setTimeout(r, 500));
      dispatch({ type: "ready", record: FIXTURE });
      return;
    }
    try {
      const record = await api.loadDischarge(input);
      dispatch({ type: "ready", record });
    } catch (err) {
      dispatch({ type: "loadFailed", error: err instanceof Error ? err.message : String(err) });
    }
  }, []);

  const logDose = useCallback(async (generic: string, slot: Slot) => {
    const local: DoseLog = { id: `local-${Date.now()}`, generic, slot, takenAt: new Date().toISOString() };
    if (stateRef.current.offline) return dispatch({ type: "dose", log: local });
    try {
      const { log, adherence } = await api.logDose(generic, slot);
      dispatch({ type: "dose", log, adherence });
    } catch {
      dispatch({ type: "dose", log: local });
    }
  }, []);

  const showSources = useCallback((sources: SourceId[]) => dispatch({ type: "highlight", sources }), []);

  const adherence = useMemo(
    () => (state.record ? computeAdherence(state.record.meds, state.doses) : { taken: 0, due: 0 }),
    [state.record, state.doses],
  );

  const value = useMemo<Ctx>(
    () => ({ ...state, dispatch, load, logDose, showSources, adherence }),
    [state, load, logDose, showSources, adherence],
  );
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreCtx);
  if (!ctx) throw new Error("useStore outside StoreProvider");
  return ctx;
}

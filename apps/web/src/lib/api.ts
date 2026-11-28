import type { Adherence, AskResult, DischargeRecord, DoseLog, FollowUpCalendar, Sample, ServerStatus, Slot } from "../types";
import { normalizeRecord } from "./normalize";
import { userCode } from "./user";

// Same origin in production (Railway serves apps/web/dist). In dev, VITE_SERVER_URL or localhost:8787.
export const SERVER_URL: string =
  import.meta.env.VITE_SERVER_URL ?? (import.meta.env.DEV ? "http://localhost:8787" : location.origin);
/** The WebSocket only hears this user's events, so it carries the pairing code. */
export const wsUrl = (): string => {
  const code = userCode();
  return SERVER_URL.replace(/^http/, "ws") + "/ws" + (code ? `?u=${encodeURIComponent(code)}` : "");
};

export class HttpError extends Error {
  /** `detail`: the server's own `{ error }` text, when it sent one. */
  constructor(public status: number, message: string, public detail?: string) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit, timeoutMs = 25_000): Promise<T> {
  const res = await fetch(SERVER_URL + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(userCode() ? { "x-halo-user": userCode()! } : {}), ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: unknown } | null;
    throw new HttpError(res.status, `${init?.method ?? "GET"} ${path} → ${res.status}`, typeof body?.error === "string" ? body.error : undefined);
  }
  if (res.status === 204) return null as T;
  return (await res.json()) as T;
}

export type JobInput = { text: string } | { images: string[] } | { sample: string };
export type JobSnapshot = { status: string; steps?: unknown[]; messages?: unknown[]; record?: unknown; rescan?: unknown };

export const api = {
  health: () => call<{ ok: boolean }>("/api/health", undefined, 4_000),
  status: () => call<ServerStatus>("/api/status", undefined, 4_000),
  async discharge(): Promise<DischargeRecord | null> {
    try {
      const r = await call<unknown>("/api/discharge", undefined, 5_000);
      return r ? normalizeRecord(r) : null;
    } catch (e) {
      if (e instanceof HttpError && e.status === 404) return null; // nothing loaded yet
      throw e;
    }
  },
  samples: () => call<Sample[]>("/api/samples", undefined, 4_000),
  /** §5: POST /api/jobs → { id }, progress over WS. Older servers: POST /api/discharge → record. */
  async startJob(body: JobInput): Promise<{ id: string } | { record: DischargeRecord }> {
    try {
      return await call<{ id: string }>("/api/jobs", { method: "POST", body: JSON.stringify(body) }, 20_000);
    } catch (e) {
      if (!(e instanceof HttpError && e.status === 404)) throw e;
      const r = await call<unknown>("/api/discharge", { method: "POST", body: JSON.stringify(body) }, 90_000);
      return { record: normalizeRecord(r) };
    }
  },
  job: (id: string) => call<JobSnapshot>(`/api/jobs/${encodeURIComponent(id)}`, undefined, 5_000),
  /** Taken doses today: §5 /api/schedule/today, else the older /api/doses?date=. */
  async takenToday(): Promise<DoseLog[]> {
    try {
      type TodaySlot = { slot: Slot; meds: { med: { generic: string }; taken: boolean; takenAt?: string }[] };
      const slots = await call<TodaySlot[]>("/api/schedule/today", undefined, 4_000);
      return slots.flatMap((s) =>
        s.meds.filter((m) => m.taken).map((m) => ({ id: `${s.slot}-${m.med.generic}`, generic: m.med.generic, slot: s.slot, takenAt: m.takenAt ?? new Date().toISOString() })),
      );
    } catch {
      return call<DoseLog[]>(`/api/doses?date=${new Date().toISOString().slice(0, 10)}`, undefined, 4_000).catch(() => []);
    }
  },
  logDose: (generic: string, slot: Slot) =>
    call<{ log: DoseLog; adherence: Adherence }>("/api/doses", {
      method: "POST",
      body: JSON.stringify({ generic, slot, takenAt: new Date().toISOString() }),
    }),
  ask: (question: string) => call<AskResult>("/api/ask", { method: "POST", body: JSON.stringify({ question }) }, 12_000),
  followups: () => call<FollowUpCalendar>("/api/followups", undefined, 4_000),
  /** Calendar file (.ics) for one visit, or every visit when `id` is left out. */
  // Plain links can't send headers, so the code rides along as ?u=.
  calendarUrl: (id?: string) => {
    const code = userCode();
    return SERVER_URL + (id ? `/api/followups/${encodeURIComponent(id)}.ics` : "/api/followups.ics") + (code ? `?u=${encodeURIComponent(code)}` : "");
  },
};

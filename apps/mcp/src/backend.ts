// Data access for the tools. Tools only talk HTTP to apps/server (BUILD_PLAN 7:
// "Yusuf's tools only call HTTP; they never import server code").
// Until Dilan's endpoints exist, HALO_DATA_SOURCE=auto falls back to a local
// fixture engine when the server can't be reached. Set it to "server" for the demo.

import type {
  AskResult, DischargeRecord, DoseResult, Med, MedLookup, NextDose, Term, VoiceEvent, WarningCheck,
} from "./types.ts";
import { FixtureBackend } from "./fixture.ts";
import { OFFLINE } from "./format.ts";

export interface Backend {
  record(): Promise<DischargeRecord>;
  meds(status: "new" | "changed" | "stopped" | "all"): Promise<Med[]>;
  med(name: string): Promise<MedLookup>;
  next(nowIso: string): Promise<NextDose>;
  term(term: string): Promise<Term | null>;
  ask(question: string): Promise<AskResult>;
  checkWarnings(symptom: string): Promise<WarningCheck>;
  logDose(input: { generic: string; takenAt: string }): Promise<DoseResult>;
  voiceEvent(e: Omit<VoiceEvent, "id" | "at">): Promise<void>;
}

/** Thrown when the Halo server can't be reached at all (not for 4xx/5xx). */
export class OfflineError extends Error {
  constructor(cause?: unknown) {
    super(OFFLINE);
    this.name = "OfflineError";
    this.cause = cause;
  }
}

export class TimeoutError extends Error {
  constructor() {
    super("I couldn't check your papers in time. Please try again.");
    this.name = "TimeoutError";
  }
}

class HttpStatusError extends Error {
  constructor(public status: number, public body: any, path: string) {
    super(`Halo server returned ${status} for ${path}`);
  }
}

export class HttpBackend implements Backend {
  /**
   * `key`: the server's HALO_DEMO_KEY, sent as `x-halo-key` (the VoiceOS-only routes require it when set).
   * `user`: the pairing code from the Halo web app (Connect page), sent as `x-halo-user` so answers come from
   * that user's papers. Empty = the server's shared demo record.
   */
  constructor(private base: string, private key = "", private user = "") {}

  private async call<T>(path: string, init: RequestInit = {}, timeoutMs = 8000): Promise<T> {
    let res: Response;
    try {
      res = await fetch(this.base.replace(/\/$/, "") + path, {
        ...init,
        headers: {
          "content-type": "application/json",
          ...(this.key ? { "x-halo-key": this.key } : {}),
          ...(this.user ? { "x-halo-user": this.user } : {}),
          ...(init.headers ?? {}),
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err: any) {
      if (err?.name === "TimeoutError" || err?.name === "AbortError") throw new TimeoutError();
      throw new OfflineError(err);
    }
    const text = await res.text();
    const body = text ? safeJson(text) : null;
    if (!res.ok) throw new HttpStatusError(res.status, body, path);
    return body as T;
  }

  async record() {
    const r = await this.call<DischargeRecord | null>("/api/discharge");
    if (!r) throw new Error("No discharge papers are loaded yet. Open Halo and load your papers first.");
    return r;
  }

  meds(status: "new" | "changed" | "stopped" | "all") {
    return this.call<Med[]>(`/api/meds?status=${status}`);
  }

  async med(name: string): Promise<MedLookup> {
    try {
      return { found: true, med: await this.call<Med>(`/api/meds/${encodeURIComponent(name)}`) };
    } catch (err) {
      if (err instanceof HttpStatusError && err.status === 404) {
        const b = err.body ?? {};
        const raw = b.matches ?? b.closeMatches ?? b.suggestions ?? [];
        const matches = (Array.isArray(raw) ? raw : []).map((m: any) => (typeof m === "string" ? m : m?.generic ?? m?.name)).filter(Boolean);
        return { found: false, matches };
      }
      throw err;
    }
  }

  next(nowIso: string) {
    return this.call<NextDose>(`/api/schedule/next?now=${encodeURIComponent(nowIso)}`);
  }

  async term(term: string) {
    try {
      return await this.call<Term>(`/api/terms/${encodeURIComponent(term)}`);
    } catch (err) {
      if (err instanceof HttpStatusError && err.status === 404) return null;
      throw err;
    }
  }

  // Server caps the model call at 8 s; give the round trip a little headroom.
  ask(question: string) {
    return this.call<AskResult>("/api/ask", { method: "POST", body: JSON.stringify({ question }) }, 9500);
  }

  checkWarnings(symptom: string) {
    return this.call<WarningCheck>("/api/warnings/check", { method: "POST", body: JSON.stringify({ symptom }) });
  }

  logDose(input: { generic: string; takenAt: string }) {
    return this.call<DoseResult>("/api/doses", { method: "POST", body: JSON.stringify(input) });
  }

  async voiceEvent(e: Omit<VoiceEvent, "id" | "at">) {
    await this.call("/api/voice-event", { method: "POST", body: JSON.stringify(e) }, 1500);
  }
}

/** Try the server; if it isn't reachable, answer from the fixture and say so on stderr. */
class AutoBackend implements Backend {
  private warned = false;
  constructor(private http: HttpBackend, private fixture: FixtureBackend) {}

  private async either<T>(fn: (b: Backend) => Promise<T>): Promise<T> {
    try {
      return await fn(this.http);
    } catch (err) {
      if (!(err instanceof OfflineError)) throw err;
      if (!this.warned) {
        console.error("[halo] server unreachable, answering from fixture (HALO_DATA_SOURCE=auto)");
        this.warned = true;
      }
      return fn(this.fixture);
    }
  }

  record() { return this.either((b) => b.record()); }
  meds(s: "new" | "changed" | "stopped" | "all") { return this.either((b) => b.meds(s)); }
  med(n: string) { return this.either((b) => b.med(n)); }
  next(now: string) { return this.either((b) => b.next(now)); }
  term(t: string) { return this.either((b) => b.term(t)); }
  ask(q: string) { return this.either((b) => b.ask(q)); }
  checkWarnings(s: string) { return this.either((b) => b.checkWarnings(s)); }
  logDose(i: { generic: string; takenAt: string }) { return this.either((b) => b.logDose(i)); }
  async voiceEvent(e: Omit<VoiceEvent, "id" | "at">) {
    // Nothing listens to voice events without the server, so don't fall back.
    await this.http.voiceEvent(e).catch(() => {});
  }
}

export function makeBackend(env = process.env): Backend {
  const base = env.HALO_SERVER_URL || "http://localhost:8787";
  const mode = (env.HALO_DATA_SOURCE || "auto").toLowerCase();
  const http = new HttpBackend(base, env.HALO_DEMO_KEY ?? "", (env.HALO_USER_CODE ?? "").trim());
  if (mode === "server") return http;
  const fixture = new FixtureBackend();
  if (mode === "fixture") return fixture;
  return new AutoBackend(http, fixture);
}

function safeJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return { raw: text };
  }
}

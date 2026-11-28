import type { Adherence, DischargeRecord, DoseLog, Slot } from "../types";

export const SERVER_URL: string = import.meta.env.VITE_SERVER_URL ?? "http://localhost:8787";
export const WS_URL: string = SERVER_URL.replace(/^http/, "ws") + "/ws";

async function call<T>(path: string, init?: RequestInit, timeoutMs = 25_000): Promise<T> {
  const res = await fetch(SERVER_URL + path, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 204) return null as T;
  if (!res.ok) throw new Error(`${init?.method ?? "GET"} ${path} → ${res.status}`);
  return (await res.json()) as T;
}

export type LoadInput = { text: string } | { images: string[] } | { sample: string };

export const api = {
  getDischarge: () => call<DischargeRecord | null>("/api/discharge", undefined, 4_000),
  loadDischarge: (body: LoadInput) =>
    call<DischargeRecord>("/api/discharge", { method: "POST", body: JSON.stringify(body) }, 60_000),
  getSamples: () => call<{ id: string; title: string }[]>("/api/samples", undefined, 4_000),
  getDoses: (date: string) => call<DoseLog[]>(`/api/doses?date=${date}`, undefined, 4_000),
  logDose: (generic: string, slot: Slot) =>
    call<{ log: DoseLog; adherence: Adherence }>("/api/doses", {
      method: "POST",
      body: JSON.stringify({ generic, slot, takenAt: new Date().toISOString() }),
    }),
};

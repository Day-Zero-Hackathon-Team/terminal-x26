// Medicine slot times are the patient's local clock, not the server's. Railway runs in UTC,
// so "08:00" must be computed in HALO_TZ (default America/Toronto) or it lands at 3 a.m. Eastern.

import type { Slot } from "@halo/shared";

export const TZ = process.env.HALO_TZ ?? "America/Toronto";

export const SLOT_TIMES: [Exclude<Slot, "as_needed">, string][] = [
  ["morning", "08:00"],
  ["midday", "13:00"],
  ["evening", "18:00"],
  ["bedtime", "21:00"],
];

const parts = (d: Date, tz = TZ) => {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => Number(f.find((p) => p.type === t)?.value);
  return { y: get("year"), m: get("month"), d: get("day"), h: get("hour"), min: get("minute") };
};

/** "2026-11-28" for the given instant, in the patient's timezone. */
export function localDate(d: Date, tz = TZ): string {
  const p = parts(d, tz);
  return `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
}

/** Minutes since local midnight, in the patient's timezone. */
export function localMinutes(d: Date, tz = TZ): number {
  const p = parts(d, tz);
  return p.h * 60 + p.min;
}

/** The instant that is `hhmm` on local date `ymd` in `tz` (handles DST by correcting twice). */
export function zonedInstant(ymd: string, hhmm: string, tz = TZ): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  const [h, min] = hhmm.split(":").map(Number);
  const want = Date.UTC(y, m - 1, d, h, min);
  let t = want;
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(t), tz);
    const shownAsUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    t += want - shownAsUtc;
  }
  return new Date(t);
}

/** Local date one day after `ymd`. */
export function nextDay(ymd: string): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** The scheduled slot closest to `at` among the slots a medicine is taken in. */
export function nearestSlot(at: Date, slots: Slot[]): Slot {
  const timed = SLOT_TIMES.filter(([s]) => slots.includes(s));
  if (!timed.length) return slots[0] ?? "as_needed";
  const now = localMinutes(at);
  const mins = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
  return timed.reduce((best, cur) => (Math.abs(mins(cur[1]) - now) < Math.abs(mins(best[1]) - now) ? cur : best))[0];
}

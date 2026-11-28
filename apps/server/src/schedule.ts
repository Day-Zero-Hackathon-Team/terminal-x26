// Schedule, dose log and adherence, all in the patient's timezone (see time.ts).

import { randomUUID } from "node:crypto";
import type { Adherence, DischargeRecord, DoseLog, Med, NextDose, Slot, TodaySlot } from "@halo/shared";
import { SLOT_TIMES, localDate, nearestSlot, nextDay, zonedInstant } from "./time.js";

const active = (r: DischargeRecord | null) => (r?.meds ?? []).filter((m) => m.status !== "stopped");

const takenSet = (doses: DoseLog[], ymd: string) =>
  new Set(doses.filter((d) => localDate(new Date(d.takenAt)) === ymd).map((d) => `${d.generic}:${d.slot}`));

export function nextDose(r: DischargeRecord | null, doses: DoseLog[], now: Date): NextDose {
  const meds = active(r);
  const today = localDate(now);
  const taken = takenSet(doses, today);
  const overdue: Med[] = [];
  for (const [slot, hhmm] of SLOT_TIMES) {
    const slotMeds = meds.filter((m) => m.times.includes(slot));
    if (!slotMeds.length) continue;
    const due = zonedInstant(today, hhmm);
    if (due <= now) {
      overdue.push(...slotMeds.filter((m) => !taken.has(`${m.generic}:${slot}`)));
      continue;
    }
    return { slot, at: due.toISOString(), meds: slotMeds, overdue };
  }
  // Past the last slot today: next is the first slot tomorrow.
  const tomorrow = nextDay(today);
  const first = SLOT_TIMES.find(([s]) => meds.some((m) => m.times.includes(s))) ?? SLOT_TIMES[0];
  return {
    slot: first[0],
    at: zonedInstant(tomorrow, first[1]).toISOString(),
    meds: meds.filter((m) => m.times.includes(first[0])),
    overdue,
  };
}

export function today(r: DischargeRecord | null, doses: DoseLog[], now: Date): TodaySlot[] {
  const meds = active(r);
  const ymd = localDate(now);
  const taken = takenSet(doses, ymd);
  const slots: TodaySlot[] = SLOT_TIMES.map(([slot, hhmm]) => ({
    slot,
    at: zonedInstant(ymd, hhmm).toISOString(),
    meds: meds.filter((m) => m.times.includes(slot)).map((med) => ({ med, taken: taken.has(`${med.generic}:${slot}`) })),
  }));
  const prn = meds.filter((m) => m.times.includes("as_needed"));
  slots.push({ slot: "as_needed", meds: prn.map((med) => ({ med, taken: taken.has(`${med.generic}:as_needed`) })) });
  return slots.filter((s) => s.meds.length);
}

/** Scheduled doses today (as-needed medicines don't count towards "due"). */
export function adherence(r: DischargeRecord | null, doses: DoseLog[], now: Date): Adherence {
  const meds = active(r);
  const ymd = localDate(now);
  const taken = takenSet(doses, ymd);
  let due = 0;
  let done = 0;
  for (const [slot] of SLOT_TIMES)
    for (const m of meds)
      if (m.times.includes(slot)) {
        due++;
        if (taken.has(`${m.generic}:${slot}`)) done++;
      }
  return { taken: done, due };
}

export type DoseInput = { generic?: unknown; takenAt?: unknown; slot?: unknown };

/** Validates a dose and builds the log entry. Returns an error string for a bad request. */
export function makeDose(r: DischargeRecord | null, input: DoseInput): DoseLog | string {
  const q = String(input.generic ?? "").toLowerCase().trim();
  if (!q) return "generic is required";
  const med = active(r).find((m) => m.generic === q || m.name.toLowerCase() === q);
  if (!med) return `no active medicine called "${q}" on the papers`;
  const takenAt = input.takenAt ? new Date(String(input.takenAt)) : new Date();
  if (Number.isNaN(takenAt.getTime())) return "takenAt is not a valid date";
  const slots: Slot[] = med.times.length ? med.times : ["as_needed"];
  const slot = slots.includes(input.slot as Slot) ? (input.slot as Slot) : nearestSlot(takenAt, slots);
  return { id: randomUUID(), generic: med.generic, takenAt: takenAt.toISOString(), slot };
}

export function dosesOn(doses: DoseLog[], ymd: string): DoseLog[] {
  return doses.filter((d) => localDate(new Date(d.takenAt)) === ymd);
}

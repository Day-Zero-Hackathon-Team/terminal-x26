import type { DoseLog, Med, Slot } from "../types";

export const SLOTS: { slot: Slot; label: string; hour?: number }[] = [
  { slot: "morning", label: "Morning", hour: 8 },
  { slot: "midday", label: "Midday", hour: 13 },
  { slot: "evening", label: "Evening", hour: 18 },
  { slot: "bedtime", label: "Bedtime", hour: 21 },
  { slot: "as_needed", label: "As needed" },
];

export const slotTime = (hour: number) =>
  new Date(2000, 0, 1, hour).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

export const activeMeds = (meds: Med[]) => meds.filter((m) => m.status !== "stopped");

export function medsIn(meds: Med[], slot: Slot) {
  return activeMeds(meds).filter((m) => m.times.includes(slot));
}

export function isTaken(logs: DoseLog[], generic: string, slot: Slot) {
  return logs.find((l) => l.generic.toLowerCase() === generic.toLowerCase() && l.slot === slot);
}

/** Scheduled doses today (as-needed doesn't count). */
export function adherence(meds: Med[], logs: DoseLog[]) {
  let due = 0;
  let taken = 0;
  for (const { slot } of SLOTS) {
    if (slot === "as_needed") continue;
    for (const m of medsIn(meds, slot)) {
      due++;
      if (isTaken(logs, m.generic, slot)) taken++;
    }
  }
  return { taken, due };
}

/** Next slot (today or tomorrow) that has untaken meds. */
export function nextDose(meds: Med[], logs: DoseLog[], now = new Date()) {
  for (let dayOffset = 0; dayOffset < 2; dayOffset++) {
    for (const s of SLOTS) {
      if (s.hour === undefined) continue;
      const at = new Date(now);
      at.setDate(now.getDate() + dayOffset);
      at.setHours(s.hour, 0, 0, 0);
      if (at <= now) continue;
      const list = medsIn(meds, s.slot).filter((m) => dayOffset > 0 || !isTaken(logs, m.generic, s.slot));
      if (list.length) return { ...s, at, meds: list };
    }
  }
  return null;
}

export function overdue(meds: Med[], logs: DoseLog[], now = new Date()) {
  return SLOTS.filter((s) => s.hour !== undefined && s.hour < now.getHours()).flatMap((s) =>
    medsIn(meds, s.slot)
      .filter((m) => !isTaken(logs, m.generic, s.slot))
      .map((m) => ({ med: m, slot: s })),
  );
}

export const todayKey = () => new Date().toISOString().slice(0, 10);

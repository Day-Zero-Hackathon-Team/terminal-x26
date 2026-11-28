import type { Med, Slot } from "./types.ts";

export const SLOT_HOURS: Record<Exclude<Slot, "as_needed">, number> = {
  morning: 8,
  midday: 13,
  evening: 18,
  bedtime: 21,
};

export const SLOT_WORD: Record<Slot, string> = {
  morning: "morning",
  midday: "midday",
  evening: "evening",
  bedtime: "bedtime",
  as_needed: "only when needed",
};

export function clockTime(iso: string | Date): string {
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

export function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase());
}

/** "Furosemide 40 mg" */
export function medLabel(m: Med): string {
  return `${titleCase(m.generic)} ${m.dose}`.trim();
}

/** "every morning and evening", "at bedtime", "only when needed for chest pain" */
export function whenWords(m: Med): string {
  if (m.status === "stopped") return "stopped";
  if (m.times.includes("as_needed")) {
    const why = m.freq.replace(/^PRN\s*/i, "").trim();
    return why ? `only when needed for ${why}` : "only when needed";
  }
  const words = m.times.map((t) => SLOT_WORD[t]);
  if (words.length === 0) return m.freq;
  if (words.length === 1) return words[0] === "bedtime" ? "at bedtime" : `every ${words[0]}`;
  return `every ${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

export function joinAnd(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export const STATUS_LABEL: Record<Med["status"], string> = {
  new: "New",
  changed: "Changed",
  stopped: "Stopped",
  continued: "Same as before",
};

/** Exact safety wording from BUILD_PLAN 4.4. Never resolve a conflict. */
export function conflictSentence(m: Med, withName = false): string | undefined {
  if (!m.conflict) return undefined;
  const what = withName ? `${titleCase(m.generic)} ${m.conflict.paper}` : m.conflict.paper;
  return `Your papers say ${what} but your hospital record says ${m.conflict.record}. Please check with your care team before your next dose.`;
}

/** Notes worth saying at dose time ("with food"), not history ("was 20 mg"). */
export function doseNote(m: Med): string | undefined {
  return m.note && !/^was\b/i.test(m.note) ? m.note : undefined;
}

/** "2026-11-26" -> "November 26". Leaves anything else alone. */
export function spokenDate(s: string | undefined): string | undefined {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const [y, mo, d] = s.split("-").map(Number);
  return new Date(y, mo - 1, d).toLocaleDateString("en-US", { month: "long", day: "numeric" });
}

export function joinOr(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} or ${items[items.length - 1]}`;
}

export const ASK_CARE_TEAM = "Your papers don't say. Please ask your care team.";
export const OFFLINE =
  "Day One isn't running on this computer. Open the Day One app and try again.";

// Local stand-in for apps/server, used only until Dilan's endpoints are up
// (or with HALO_DATA_SOURCE=fixture in verify.ts). It reads the shared
// fixtures/record.json if it exists, else apps/mcp/fixtures/record.dev.json.
// Deliberately simple: no model calls, keyword matching only, in-memory dose log.

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Backend } from "./backend.ts";
import type {
  AskResult, DischargeRecord, DoseLog, DoseResult, Med, MedLookup, NextDose, Slot, Term, VoiceEvent, Warning, WarningCheck,
} from "./types.ts";
import { SLOT_HOURS } from "./format.ts";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

function loadRecord(): DischargeRecord {
  const shared = here("../../../fixtures/record.json");
  const path = existsSync(shared) ? shared : here("../fixtures/record.dev.json");
  return JSON.parse(readFileSync(path, "utf8"));
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

function lev(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

const STOP = new Set("i me my can should do does did is am are the a an to of for and or in on at it with what when how why take taking".split(" "));
const words = (s: string) => s.toLowerCase().match(/[a-z0-9]+/g)?.filter((w) => w.length > 2 && !STOP.has(w)) ?? [];

const SLOTS: Exclude<Slot, "as_needed">[] = ["morning", "midday", "evening", "bedtime"];

function slotDate(day: Date, slot: Exclude<Slot, "as_needed">) {
  const d = new Date(day);
  d.setHours(SLOT_HOURS[slot], 0, 0, 0);
  return d;
}

const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

export class FixtureBackend implements Backend {
  private rec = loadRecord();
  private terms: Term[] = JSON.parse(readFileSync(here("../fixtures/terms.dev.json"), "utf8"));
  private doses: DoseLog[] = [];

  private scheduled = () => this.rec.meds.filter((m) => m.status !== "stopped" && !m.times.includes("as_needed"));

  async record() {
    return this.rec;
  }

  async meds(status: "new" | "changed" | "stopped" | "all") {
    return status === "all" ? this.rec.meds : this.rec.meds.filter((m) => m.status === status);
  }

  async med(name: string): Promise<MedLookup> {
    const q = norm(name);
    const keys = (m: Med) => [norm(m.generic), norm(m.name)];
    const hit =
      this.rec.meds.find((m) => keys(m).includes(q)) ??
      this.rec.meds.find((m) => keys(m).some((k) => k.startsWith(q) || q.startsWith(k))) ??
      this.rec.meds.find((m) => keys(m).some((k) => q.length >= 4 && (k.includes(q) || q.includes(k)))) ??
      this.rec.meds.find((m) => keys(m).some((k) => lev(k, q) <= 2));
    if (hit) return { found: true, med: hit };
    const matches = this.rec.meds
      .map((m) => ({ g: m.generic, d: Math.min(...keys(m).map((k) => lev(k, q))) }))
      .filter((x) => x.d <= Math.max(3, Math.floor(q.length / 3)))
      .sort((a, b) => a.d - b.d)
      .slice(0, 3)
      .map((x) => x.g);
    return { found: false, matches };
  }

  private takenIn(day: Date, generic: string, slot: Slot) {
    return this.doses.some((d) => d.generic === generic && d.slot === slot && sameDay(new Date(d.takenAt), day));
  }

  async next(nowIso: string): Promise<NextDose> {
    const now = new Date(nowIso);
    const meds = this.scheduled();
    for (let dayOffset = 0; dayOffset < 2; dayOffset++) {
      const day = new Date(now);
      day.setDate(now.getDate() + dayOffset);
      for (const slot of SLOTS) {
        const at = slotDate(day, slot);
        if (at <= now) continue;
        const due = meds.filter((m) => m.times.includes(slot));
        if (!due.length) continue;
        // Overdue = doses from the slot just before this one, today, not logged.
        const prev = SLOTS[SLOTS.indexOf(slot) - 1];
        const overdue =
          dayOffset === 0 && prev
            ? meds.filter((m) => m.times.includes(prev) && !this.takenIn(now, m.generic, prev))
            : [];
        return { slot, at: at.toISOString(), meds: due, overdue };
      }
    }
    throw new Error("No scheduled medicines found on your papers.");
  }

  async term(term: string) {
    const q = norm(term);
    return this.terms.find((t) => norm(t.term) === q) ?? null;
  }

  async ask(question: string): Promise<AskResult> {
    const q = new Set(words(question));
    const scored = this.rec.lines
      .map((l) => ({ l, s: words(l.text).filter((w) => q.has(w) || q.has(w.replace(/s$/, ""))).length }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s);
    if (!scored.length) return { answered: false, answer: "", sources: [] };
    const top = scored[0].l;
    return { answered: true, answer: `Your papers say: "${top.text}"`, sources: [top.id] };
  }

  async checkWarnings(symptom: string): Promise<WarningCheck> {
    const s = symptom.toLowerCase();
    const rules: [RegExp, RegExp][] = [
      [/(gain|gained|weigh|pound|lb|heavier)/, /weight|lb/],
      [/(breath|breathe|breathing|winded|lie flat)/, /breath|lie flat/],
      [/chest/, /chest/],
      [/(faint|pass(ed)? out|dizz|lighthead)/, /faint|pass\w* out|dizz/],
      [/(swell|swollen|puffy|ankle)/, /swell|ankle/],
    ];
    // Match on the paper wording (source lines), like the server does.
    const byId = new Map(this.rec.lines.map((l) => [l.id, l.text]));
    const paper = (w: Warning) => (w.sources.map((id) => byId.get(id)).filter(Boolean).join(" ") || w.text).toLowerCase();
    let matched = this.rec.warnings.filter((w) => rules.some(([user, p]) => user.test(s) && p.test(paper(w))));
    // Per-day and per-week weight limits: keep the one matching the time frame the user gave.
    const weight = matched.filter((w) => /weight|lb/.test(paper(w)));
    const frame = /(today|yesterday|overnight|this morning|one day|a day)/.test(s) ? /\bday\b/ : /week/.test(s) ? /\bweek\b/ : null;
    if (weight.length > 1 && frame) {
      const keep = weight.filter((w) => frame.test(paper(w)));
      if (keep.length) matched = matched.filter((w) => !weight.includes(w) || keep.includes(w));
    }
    const order = ["call_911", "go_to_er", "call_doctor"] as const;
    const action = order.find((a) => matched.some((m) => m.action === a));
    return { matched, action };
  }

  async logDose({ generic, takenAt }: { generic: string; takenAt: string }): Promise<DoseResult> {
    const med = this.rec.meds.find((m) => m.generic === generic);
    if (!med) throw new Error(`${generic} isn't on your papers.`);
    const t = new Date(takenAt);
    const slot: Slot = med.times.includes("as_needed")
      ? "as_needed"
      : (med.times as Exclude<Slot, "as_needed">[]).reduce((best, s) =>
          Math.abs(slotDate(t, s).getTime() - t.getTime()) < Math.abs(slotDate(t, best).getTime() - t.getTime()) ? s : best,
        );
    const log: DoseLog = { id: `dose_${this.doses.length + 1}`, generic, takenAt: t.toISOString(), slot };
    this.doses.push(log);
    const due = this.scheduled().reduce((n, m) => n + m.times.length, 0);
    const taken = this.doses.filter((d) => d.slot !== "as_needed" && sameDay(new Date(d.takenAt), t)).length;
    return { log, adherence: { taken, due } };
  }

  async voiceEvent(_e: Omit<VoiceEvent, "id" | "at">) {}
}

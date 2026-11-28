import type { Agent, DischargeRecord, FollowUp, Med, Section, Warning, WsEvent } from "../types";

/* The server may still send the pre-§5 shape (diagnoses / homeCare / warningSigns). Map it onto §5 so the
   UI has one shape to render. Anything already in §5 shape passes through, with missing arrays defaulted. */

type LegacyItem = { text: string; plain: string; sources: string[] };
type Legacy = Omit<Partial<DischargeRecord>, "followUps" | "check"> & {
  diagnoses?: LegacyItem[];
  homeCare?: LegacyItem[];
  warningSigns?: (LegacyItem & { action: Warning["action"] })[];
  followUps?: (LegacyItem & { who: string; when: string; dueDate?: string })[];
  check?: { pass: boolean; readingGrade: number; retries?: number; issues: unknown[] };
};

const bullets = (key: string, items: LegacyItem[] = []) =>
  items.map((it, i) => ({ id: `${key}-${i + 1}`, text: it.plain ?? it.text, sources: it.sources ?? [] }));

export function normalizeRecord(raw: unknown): DischargeRecord {
  const r = raw as Legacy;
  const meds = (r.meds ?? []) as Med[];
  const sections: Section[] =
    r.sections ??
    [
      { key: "stay", title: "Why you were in hospital", bullets: bullets("stay", r.diagnoses) },
      {
        key: "meds",
        title: "Your medicines",
        bullets: meds.map((m, i) => ({
          id: `meds-${i + 1}`,
          text: m.status === "stopped" ? `Stop taking ${m.generic}. ${m.plain}` : `${cap(m.generic)} ${m.dose}: ${m.plain}`,
          sources: m.sources.filter((s) => /^p\d+:L/.test(s) || s.startsWith("record:")),
        })),
      },
      { key: "home", title: "What to do at home", bullets: bullets("home", r.homeCare) },
      { key: "followups", title: "Your follow-up visits", bullets: bullets("followups", r.followUps) },
    ];
  const followUps: FollowUp[] = (r.followUps ?? []).map((f, i) => ({
    id: (f as unknown as FollowUp).id ?? `fu-${i + 1}`,
    text: (f as unknown as Partial<LegacyItem>).plain ?? f.text,
    sources: f.sources,
    who: f.who,
    when: f.when,
    dueDate: f.dueDate,
  }));
  const warnings: Warning[] =
    r.warnings ?? (r.warningSigns ?? []).map((w, i) => ({ id: `w-${i + 1}`, text: w.plain ?? w.text, sources: w.sources, action: w.action }));
  const check: { pass: boolean; readingGrade: number; retries?: number; issues: unknown[] } = r.check ?? { pass: true, readingGrade: 0, issues: [] };
  return {
    id: r.id ?? "record",
    patient: r.patient ?? { name: "Your papers" },
    admitted: r.admitted,
    discharged: r.discharged,
    hospital: r.hospital,
    attending: r.attending,
    lines: r.lines ?? [],
    sections,
    fallbacks: r.fallbacks ?? [],
    meds,
    recordOnlyMeds: r.recordOnlyMeds ?? [],
    followUps,
    warnings,
    questionsForDoctor: r.questionsForDoctor ?? [],
    lookups: r.lookups ?? {},
    check: {
      pass: check.pass,
      readingGrade: check.readingGrade,
      retries: check.retries ?? 0,
      issues: (check.issues ?? []).map((x) => (typeof x === "string" ? { bullet: "", type: x } : (x as DischargeRecord["check"]["issues"][number]))),
    },
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const legacyStep: Record<string, Agent> = { reading: "scan", extracting: "extract", checking: "safety" };

/** Accept the older event names too. Returns one or more §5 events. */
export function normalizeEvent(raw: Record<string, unknown>): WsEvent[] {
  const t = raw.type;
  if (t === "discharge.progress") {
    const agent = legacyStep[String(raw.step)] ?? "extract";
    return [{ type: "job.step", jobId: "legacy", step: { agent, status: "running", detail: raw.detail as string | undefined } }];
  }
  if (t === "discharge.ready") return [{ type: "discharge.ready", record: normalizeRecord(raw.record) }];
  if (t === "ui.navigate" && raw.view === "schedule") return [{ type: "ui.navigate", view: "today" }];
  return [raw as unknown as WsEvent];
}

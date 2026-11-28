// The job pipeline behind POST /api/jobs (BUILD_PLAN section 6):
// Scan -> number lines -> Extract -> Lookup -> Simplify -> Safety (max 2 retries, then fallback) -> save.
// Every step emits job.step; every handoff / critique / retry / fallback emits job.message.

import { randomUUID } from "node:crypto";
import type {
  AgentMsg,
  AgentName,
  Bullet,
  DischargeRecord,
  Fallback,
  Job,
  JobStep,
  Line,
  SafetyIssue,
  Section,
  SectionKey,
  Warning,
} from "@halo/shared";
import { numberLines } from "../lines.js";
import { transcribePages } from "../llm.js";
import { broadcast } from "../ws.js";
import { extract, type Extracted } from "./extract.js";
import { lookup } from "./lookup.js";
import { simplify, type Part, type Simplified } from "./simplify.js";
import { codeChecks, modelReview, type PartIssue } from "./safety.js";

export type JobInput = { text?: string; images?: string[]; sampleText?: string; sampleId?: string };

const MAX_RETRIES = 2;
const AGENTS: AgentName[] = ["scan", "extract", "lookup", "simplify", "safety"];
const TITLES: Record<SectionKey, string> = {
  stay: "Why you were in the hospital",
  meds: "Your medicines",
  home: "What to do at home",
  followups: "Your follow-up visits",
};

export const jobs = new Map<string, Job>();
/** Which user started each job: GET /api/jobs/:id only answers its owner. */
export const jobOwner = new Map<string, string>();

class Reporter {
  constructor(public id: string, public job: Job, public user: string) {}
  step(agent: AgentName, status: JobStep["status"], detail?: string) {
    const s = this.job.steps.find((x) => x.agent === agent)!;
    s.status = status;
    s.detail = detail;
    broadcast(this.user, { type: "job.step", jobId: this.id, step: { ...s } });
  }
  msg(from: string, to: string, kind: AgentMsg["kind"], text: string) {
    const m: AgentMsg = { at: Date.now(), from, to, kind, text };
    this.job.messages.push(m);
    broadcast(this.user, { type: "job.message", jobId: this.id, msg: m });
  }
}

const original = (lines: Line[], items: { sources: string[] }[]): Line[] => {
  const ids = new Set(items.flatMap((i) => i.sources));
  return lines.filter((l) => ids.has(l.id));
};

function assemble(
  id: string,
  x: Extracted,
  lines: Line[],
  look: ReturnType<typeof lookup>,
  s: Simplified,
  failed: Set<Part>,
  check: DischargeRecord["check"],
): DischargeRecord {
  const lookups = { ...look.lookups };
  const meds = look.meds.map((m) => {
    const plain = s.purposes[m.generic] ?? "";
    if (plain) lookups[`drug:${m.generic}`] = { kind: "drug" as const, label: m.generic, text: `${plain} (general description, not from your papers)` };
    return { ...m, plain, sources: plain ? [...m.sources, `drug:${m.generic}`] : m.sources };
  });

  const sections: Section[] = [];
  const fallbacks: Fallback[] = [];
  const add = (key: SectionKey, part: Part, bullets: Bullet[], orig: Line[]) => {
    if (failed.has(part)) fallbacks.push({ key, title: TITLES[key], original: orig });
    else sections.push({ key, title: TITLES[key], bullets });
  };
  add("stay", "stayFollow", s.stay, original(lines, [...x.diagnoses, ...x.course]));
  add("meds", "meds", s.meds, original(lines, x.meds));
  add("home", "home", s.home, original(lines, x.homeCare));
  add("followups", "stayFollow", s.followUps.map(({ id, text, sources }) => ({ id, text, sources })), original(lines, x.followUps));

  // Warnings are never dropped: if the rewrite failed, the papers' own words are used.
  const byLine = new Map(lines.map((l) => [l.id, l.text]));
  const warnings: Warning[] = failed.has("warnQ")
    ? x.warnings.map((w, i) => ({ id: `warn-${i + 1}`, text: w.sources.map((s) => byLine.get(s)).join(" ") || w.text, sources: w.sources, action: w.action }))
    : s.warnings;
  const followUps = failed.has("stayFollow")
    ? x.followUps.map((f, i) => ({ id: `fu-${i + 1}`, text: f.text, sources: f.sources, who: f.who, when: f.when, ...(f.dueDate ? { dueDate: f.dueDate } : {}) }))
    : s.followUps;

  return {
    id,
    patient: { name: x.patient.name, dob: x.patient.dob, ...(look.matchedRecordId ? { matchedRecordId: look.matchedRecordId } : {}) },
    admitted: x.admitted,
    discharged: x.discharged,
    hospital: x.hospital,
    attending: x.attending,
    lines,
    sections,
    fallbacks,
    meds,
    recordOnlyMeds: look.recordOnlyMeds,
    followUps,
    warnings,
    questionsForDoctor: failed.has("warnQ") ? [] : s.questions,
    lookups,
    check,
  };
}

const describe = (i: SafetyIssue) => `${i.bullet}: ${i.type}${i.fix ? ` (${i.fix})` : ""}`;

/** Runs the whole pipeline. Resolves with the record; throws if a step can't continue. */
export async function runPipeline(r: Reporter, inp: JobInput): Promise<DischargeRecord> {
  const t0 = Date.now();

  // 1. Scan (photos only)
  let text = inp.text ?? inp.sampleText ?? "";
  if (inp.images?.length) {
    r.step("scan", "running", `Reading ${inp.images.length} page(s)`);
    text = await transcribePages(inp.images);
    const pages = text.split(/^--- page \d+ ---$/m);
    const bad = pages
      .map((p, i) => ({ page: i + 1, n: (p.match(/\[unreadable\]/g) ?? []).length, len: p.trim().length }))
      .filter((p) => p.n >= 3 || p.len < 40)
      .map((p) => ({ page: p.page, problem: p.len < 40 ? "almost no text found" : "several words unreadable (blurry?)" }));
    if (bad.length) {
      r.job.rescan = bad;
      r.job.status = "rescan";
      broadcast(r.user, { type: "job.rescan", jobId: r.id, pages: bad });
      r.step("scan", "failed", `Please retake page ${bad.map((b) => b.page).join(", ")}`);
      throw new Error("rescan");
    }
    r.step("scan", "done", `${pages.length} page(s) read`);
    r.msg("scan", "extract", "handoff", "Transcribed the photos; numbering the lines");
  } else {
    r.step("scan", "done", "Text given, no photos to read");
  }

  // 2 + 3. Number lines, Extract
  const lines = numberLines(text);
  if (lines.length < 3) throw new Error("The papers look empty");
  r.step("extract", "running", `${lines.length} lines`);
  const ex = await extract(lines, (kind, t) => r.msg("extract", "extract", kind, t));
  r.step("extract", "done", `${ex.data.meds.length} medicines, ${ex.data.warnings.length} warning signs (${(ex.ms / 1000).toFixed(1)} s)`);
  for (const i of ex.issues) r.msg("extract", "safety", "info", `${i.kind}: ${i.detail}`);
  r.msg("extract", "lookup", "handoff", "Facts extracted with their source lines");

  // 4. Lookup
  r.step("lookup", "running");
  const look = lookup(ex.data);
  for (const n of look.notes) r.msg("lookup", "simplify", n.startsWith("Dose conflict") ? "critique" : "info", n);
  r.step("lookup", "done", look.matchedRecordId ? `Hospital record ${look.matchedRecordId}` : "No hospital record match");

  // 5 + 6. Simplify, Safety, retries
  const inpS = { x: ex.data, lines, meds: look.meds, lookups: look.lookups };
  r.step("simplify", "running", "4 parts in parallel");
  let s = await simplify(inpS);
  r.step("simplify", "done");
  r.msg("simplify", "safety", "handoff", "Plain-language draft ready for checking");

  let retries = 0;
  let issues: PartIssue[] = [];
  let grade = 0;
  let reviewError: string | undefined;
  for (;;) {
    r.step("safety", "running", retries ? `revision ${retries}` : undefined);
    const code = codeChecks(s, ex.data, look.meds, lines, look.lookups);
    let review = await modelReview(s, lines, look.lookups);
    if (review.error) {
      r.msg("safety", "safety", "retry", `Model review failed (${review.error}); trying once more`);
      review = await modelReview(s, lines, look.lookups);
    }
    reviewError = review.error;
    if (reviewError) r.msg("safety", "safety", "critique", `Model review could not run: ${reviewError}`);
    issues = [...code.issues, ...review.issues];
    grade = code.grade;
    if (!issues.length || retries >= MAX_RETRIES) break;

    const byPart: Partial<Record<Part, string[]>> = {};
    for (const i of issues) (byPart[i.part] ??= []).push(describe(i));
    for (const [part, list] of Object.entries(byPart))
      r.msg("safety", "simplify", "critique", `${part}: ${list.length} problem(s), e.g. ${list[0]}`);
    retries++;
    r.step("simplify", "running", `revision ${retries}: ${Object.keys(byPart).join(", ")}`);
    r.msg("simplify", "safety", "retry", `Rewriting ${Object.keys(byPart).join(", ")}`);
    s = await simplify(inpS, byPart, s);
    r.step("simplify", "done", `revision ${retries}`);
  }

  const failed = new Set(issues.map((i) => i.part));
  for (const p of failed) r.msg("safety", "web", "fallback", `${p} still failing after ${retries} retries; showing the original text with "Ask your care team"`);
  // An unreviewed draft is never reported as checked: code checks alone don't catch added advice.
  const skipped = reviewError ? [{ bullet: "all", type: "review_skipped", fix: `The model review could not run (${reviewError}).` }] : [];
  const check = { pass: failed.size === 0 && !reviewError, readingGrade: grade, retries, issues: [...issues.map(({ part: _p, ...i }) => i), ...skipped] };
  r.step(
    "safety",
    failed.size || reviewError ? "failed" : "done",
    failed.size ? `partial: ${[...failed].join(", ")} fell back to the original` : reviewError ? "partial: model review could not run" : `passed, grade ${grade}`,
  );

  const record = assemble(inp.sampleId ? `sample-${inp.sampleId}` : `rec-${randomUUID().slice(0, 8)}`, ex.data, lines, look, s, failed, check);
  r.msg("safety", "web", "info", `Done in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return record;
}

/** Starts a job in the background and returns its id. `onDone` saves and broadcasts the record. */
export function startJob(inp: JobInput, user: string, onDone: (rec: DischargeRecord) => void): string {
  const id = randomUUID();
  const job: Job = { status: "running", steps: AGENTS.map((agent) => ({ agent, status: "waiting" })), messages: [] };
  jobs.set(id, job);
  jobOwner.set(id, user);
  const r = new Reporter(id, job, user);
  runPipeline(r, inp)
    .then((rec) => {
      job.record = rec;
      job.status = "done";
      onDone(rec);
    })
    .catch((e: Error) => {
      if (job.status === "rescan") return;
      job.status = "failed";
      const running = job.steps.find((s) => s.status === "running");
      if (running) r.step(running.agent, "failed", e.message);
      r.msg("pipeline", "web", "info", `Failed: ${e.message}`);
      console.error(`[job ${id}]`, e);
    });
  return id;
}

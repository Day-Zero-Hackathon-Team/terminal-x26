// Step 6 of the pipeline (BUILD_PLAN section 6): Safety checker.
// Code checks (doses unchanged, no new numbers, every warning kept with its action, every bullet
// sourced, reading grade <= 7), then a SEPARATE Ultra review for added advice or changed meaning.
// The runner sends failing parts back to Simplify (max 2 retries), then falls back to the original lines.

import type { Bullet, Line, Lookup, Med, SafetyIssue, SourceId } from "@halo/shared";
import type { Extracted } from "./extract.js";
import type { Part, Simplified } from "./simplify.js";
import { chatJson, MODELS } from "../llm.js";

export type PartIssue = SafetyIssue & { part: Part };

export const MAX_GRADE = 7;

// ---- Reading grade (Flesch-Kincaid), ignoring drug names, which no rewrite can shorten ----

function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const groups = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups?.length ?? 1);
}

export function readingGrade(texts: string[], skip: Set<string> = new Set()): number {
  // Each bullet ends a sentence, even without a full stop; otherwise bullets merge into one huge "sentence".
  const text = texts.map((t) => (/[.!?]\s*$/.test(t.trim()) ? t.trim() : `${t.trim()}.`)).join(" ");
  const sentences = Math.max(1, text.split(/[.!?]+(?:\s|$)/).filter((s) => s.trim()).length);
  const words = text.split(/\s+/).map((w) => w.replace(/[^A-Za-z'-]/g, "")).filter((w) => w && !skip.has(w.toLowerCase()));
  if (!words.length) return 0;
  const syl = words.reduce((n, w) => n + syllables(w), 0);
  return Math.round((0.39 * (words.length / sentences) + 11.8 * (syl / words.length) - 15.59) * 10) / 10;
}

// ---- Code checks ----

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, "");
const NUM = /\d+(?:[.,]\d+)?/g;

const partOf = (bulletId: string): Part =>
  bulletId.startsWith("meds") ? "meds" : bulletId.startsWith("home") ? "home" : bulletId.startsWith("warn") ? "warnQ" : "stayFollow";

function sourceText(b: Bullet, byLine: Map<string, Line>, lookups: Record<SourceId, Lookup>): string {
  return b.sources.map((s) => byLine.get(s)?.text ?? lookups[s]?.text ?? "").join(" ");
}

export function codeChecks(
  s: Simplified,
  x: Extracted,
  meds: Med[],
  lines: Line[],
  lookups: Record<SourceId, Lookup>,
): { issues: PartIssue[]; grade: number } {
  const issues: PartIssue[] = [];
  const byLine = new Map(lines.map((l) => [l.id, l]));
  const all: Bullet[] = [...s.stay, ...s.followUps, ...s.meds, ...s.home, ...s.warnings];

  for (const b of all) {
    // Every bullet points back to at least one real line of the papers.
    if (!b.sources.some((id) => byLine.has(id)))
      issues.push({ part: partOf(b.id), bullet: b.id, type: "no_source", fix: "Cite the paper line(s) this comes from." });
    // No number appears that isn't in its sources (catches changed doses, times and limits).
    // Whole numbers only: "4" must not pass because the source says "40 mg".
    const srcNums = new Set(sourceText(b, byLine, lookups).match(NUM) ?? []);
    for (const n of b.text.match(NUM) ?? [])
      if (!srcNums.has(n))
        issues.push({ part: partOf(b.id), bullet: b.id, type: "new_number", fix: `"${n}" is not in the cited lines. Copy numbers exactly from the papers.` });
  }

  // Every paper dose appears unchanged in the medicines section.
  for (const m of meds) {
    const dose = squash(m.dose);
    const re = new RegExp(`(?<![\\d.])${dose.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
    if (!s.meds.some((b) => re.test(squash(b.text))))
      issues.push({ part: "meds", bullet: "meds", type: "dose_changed", fix: `${m.generic}: the dose must read exactly "${m.dose}".` });
    if (m.conflict && !s.meds.some((b) => re.test(squash(b.text)) && /care team/i.test(b.text)))
      issues.push({ part: "meds", bullet: "meds", type: "conflict_not_flagged", fix: `${m.generic}: say both doses (${m.conflict.paper} and ${m.conflict.record}) and "Check with your care team."` });
  }

  // Every warning line on the papers maps to a warning with the same (or a more urgent) action.
  const rank = { call_911: 0, go_to_er: 1, call_doctor: 2 } as const;
  for (const w of x.warnings) {
    const hit = s.warnings.find((sw) => sw.sources.some((id) => w.sources.includes(id)));
    if (!hit) issues.push({ part: "warnQ", bullet: "warnings", type: "warning_dropped", fix: `Keep this warning: "${w.text}".` });
    else if (rank[hit.action] > rank[w.action])
      issues.push({ part: "warnQ", bullet: hit.id, type: "warning_downgraded", fix: `"${w.text}" must stay ${w.action}.` });
  }

  // Reading level per part.
  const skip = new Set(meds.flatMap((m) => [m.generic, m.name.toLowerCase()]));
  const parts: [Part, Bullet[]][] = [
    ["stayFollow", [...s.stay, ...s.followUps]],
    ["meds", s.meds],
    ["home", s.home],
    ["warnQ", s.warnings],
  ];
  for (const [part, bs] of parts) {
    const g = readingGrade(bs.map((b) => b.text), skip);
    if (bs.length && g > MAX_GRADE) issues.push({ part, bullet: part, type: "reading_grade", fix: `Reading grade ${g}; use shorter words and sentences (target ${MAX_GRADE - 1}).` });
  }
  const grade = readingGrade(all.map((b) => b.text), skip);
  return { issues, grade };
}

// ---- Model review ----

export async function modelReview(
  s: Simplified,
  lines: Line[],
  lookups: Record<SourceId, Lookup>,
): Promise<{ issues: PartIssue[]; error?: string }> {
  const byLine = new Map(lines.map((l) => [l.id, l]));
  const all: Bullet[] = [...s.stay, ...s.followUps, ...s.meds, ...s.home, ...s.warnings];
  const list = all.map((b) => `${b.id}: ${b.text}\n   SOURCE: ${sourceText(b, byLine, lookups)}`).join("\n");
  try {
    const out = await chatJson<{ issues?: { bullet?: string; type?: string; fix?: string }[] }>({
      model: MODELS.extract,
      system: `You are a strict medical-safety reviewer. Each bullet is a plain-language rewrite of its SOURCE text from a patient's discharge papers.
Flag a bullet ONLY if it (a) adds advice, instructions or facts not in its source, (b) changes the meaning, a dose, a time or a limit, or (c) weakens a warning.
Simpler wording, dropped jargon and "you" phrasing are fine. Do not flag style.
Return ONLY JSON {"issues": [{"bullet": "<id>", "type": "added_advice"|"changed_meaning"|"weakened_warning", "fix": "<what to change>"}]}. Empty list if all are faithful.`,
      user: list,
      timeoutMs: 40_000,
      maxTokens: 2000,
    });
    const ids = new Set(all.map((b) => b.id));
    const issues = (out.issues ?? [])
      .filter((i) => i.bullet && ids.has(i.bullet))
      .map((i) => ({ part: partOf(i.bullet!), bullet: i.bullet!, type: String(i.type ?? "changed_meaning"), fix: i.fix ? String(i.fix) : undefined }));
    return { issues };
  } catch (e) {
    return { issues: [], error: (e as Error).message };
  }
}

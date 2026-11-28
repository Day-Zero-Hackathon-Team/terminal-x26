// Step 3 of the pipeline (BUILD_PLAN section 6): Extract.
// One Ultra call turns the numbered lines into structured facts, each tied to the lines it came from.
// Code then checks every medicine's dose is copied exactly from its source line, and re-extracts
// a failing medicine once. Nothing here rewrites wording for patients: that is Simplify's job.

import type { Line, MedStatus, SourceId, WarningAction } from "@halo/shared";
import { chatJson, MODELS } from "../llm.js";

export type ExtractedMed = {
  name: string;
  generic: string;
  dose: string;
  route?: string;
  freq: string;
  status: MedStatus;
  note?: string;
  sources: SourceId[];
};

export type ExtractedItem = { text: string; sources: SourceId[] };

export type Extracted = {
  patient: { name: string; dob?: string };
  admitted?: string;
  discharged?: string;
  hospital?: string;
  attending?: string;
  diagnoses: ExtractedItem[];
  /** Hospital course: what happened during the stay */
  course: ExtractedItem[];
  meds: ExtractedMed[];
  homeCare: ExtractedItem[];
  followUps: (ExtractedItem & { who: string; when: string; dueDate?: string })[];
  warnings: (ExtractedItem & { action: WarningAction })[];
  /** Abbreviations and jargon found on the papers, as written ("BID", "HFrEF") */
  terms: string[];
};

export type ExtractIssue = { kind: "dose_not_on_line" | "dropped_source" | "missing_field"; detail: string };

export type ExtractResult = { data: Extracted; issues: ExtractIssue[]; retriedMeds: string[]; ms: number };

const SYSTEM = `You read hospital discharge papers and extract facts as JSON. You never give advice.

Each input line starts with its id, like "p1:L14". Every item you output must cite the ids of the lines it came from in "sources" (use the exact ids; a range like "p1:L14-16" is allowed).

Rules:
- Copy every medicine dose EXACTLY as written, including the unit (e.g. "12.5 mg", "0.4 mg"). Never convert or round.
- "status" comes only from the papers: "new", "changed", "stopped" or "continued". If the papers don't say, use "continued".
- "generic" is the lowercase generic drug name (Lasix -> furosemide). "name" is the name as written.
- "freq" is the frequency as written ("BID", "daily", "qHS", "q5min PRN chest pain").
- Put "was 10 mg", "with food", "max 3 doses" style details in "note".
- Warnings: every line listed under a "call 911", "return to ED/ER" or "call your doctor" heading is one warning. action is "call_911" for 911/ED/ER headings, "call_doctor" for call-your-doctor headings. Copy the text as written.
- Dates as YYYY-MM-DD when the papers give a full date.
- "terms": every medical abbreviation or jargon word on the papers, as written (BID, PO, PRN, CHF, s/p...).
- Do not invent anything that is not on the papers. Leave a field out or use an empty list instead.`;

// Extract runs as two parallel calls so it fits the 60 s pipeline budget (BUILD_PLAN 6).
const PART_MEDS = `Return ONLY this JSON object:
{
  "patient": {"name": string, "dob"?: string},
  "admitted"?: string, "discharged"?: string, "hospital"?: string, "attending"?: string,
  "meds": [{"name": string, "generic": string, "dose": string, "route"?: string, "freq": string, "status": "new"|"changed"|"stopped"|"continued", "note"?: string, "sources": string[]}],
  "terms": string[]
}`;

const PART_REST = `Return ONLY this JSON object:
{
  "diagnoses": [{"text": string, "sources": string[]}],
  "course": [{"text": string, "sources": string[]}],
  "homeCare": [{"text": string, "sources": string[]}],
  "followUps": [{"text": string, "who": string, "when": string, "dueDate"?: string, "sources": string[]}],
  "warnings": [{"text": string, "action": "call_911"|"go_to_er"|"call_doctor", "sources": string[]}]
}`;

const numbered = (lines: Line[]) => lines.map((l) => `${l.id} ${l.text}`).join("\n");

/** "p1:L14-16" -> ["p1:L14", "p1:L15", "p1:L16"]; anything else passes through. */
export function expandSource(id: string): string[] {
  const m = /^p(\d+):L(\d+)-(\d+)$/.exec(id.trim());
  if (!m) return [id.trim()];
  const [, page, from, to] = m;
  const out: string[] = [];
  for (let n = Number(from); n <= Number(to) && out.length < 50; n++) out.push(`p${page}:L${n}`);
  return out;
}

const squash = (s: string) => s.toLowerCase().replace(/\s+/g, "");

/** True if the dose string appears, ignoring spaces and case, on one of the med's source lines. */
export function doseOnLine(med: ExtractedMed, byId: Map<string, Line>): boolean {
  const dose = squash(med.dose ?? "");
  if (!dose) return false;
  // The dose must not be the tail of a bigger number: "2.5 mg" must not match "12.5 mg".
  const re = new RegExp(`(?<![\\d.])${dose.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`);
  return med.sources.some((s) => re.test(squash(byId.get(s)?.text ?? "")));
}

function cleanSources(raw: unknown, byId: Map<string, Line>, where: string, issues: ExtractIssue[]): SourceId[] {
  const list = Array.isArray(raw) ? raw.map(String).flatMap(expandSource) : [];
  const ok = [...new Set(list.filter((s) => byId.has(s)))];
  const dropped = list.filter((s) => !byId.has(s));
  if (dropped.length) issues.push({ kind: "dropped_source", detail: `${where}: ${dropped.join(", ")}` });
  return ok;
}

function cleanItems<T extends { sources?: unknown }>(raw: unknown, byId: Map<string, Line>, where: string, issues: ExtractIssue[]) {
  const arr = Array.isArray(raw) ? (raw as T[]) : [];
  return arr
    .map((x, i) => ({ ...x, sources: cleanSources(x.sources, byId, `${where}[${i}]`, issues) }))
    // An item with no valid source is dropped: nothing is said without a source.
    .filter((x) => x.sources.length > 0);
}

// The model sometimes answers "NEW" or "Continued"; anything unrecognised counts as continued.
function toStatus(raw: unknown): MedStatus {
  const s = String(raw ?? "").toLowerCase().trim();
  return s === "new" || s === "changed" || s === "stopped" ? s : "continued";
}

function sanitize(raw: Partial<Extracted>, byId: Map<string, Line>, issues: ExtractIssue[]): Extracted {
  if (!raw.patient?.name) issues.push({ kind: "missing_field", detail: "patient.name" });
  const meds = cleanItems<ExtractedMed>(raw.meds, byId, "meds", issues).map((m) => ({
    ...m,
    generic: String(m.generic ?? m.name ?? "").toLowerCase().trim(),
    dose: String(m.dose ?? "").trim(),
    freq: String(m.freq ?? "").trim(),
    status: toStatus(m.status),
  }));
  return {
    patient: { name: raw.patient?.name ?? "", dob: raw.patient?.dob },
    admitted: raw.admitted,
    discharged: raw.discharged,
    hospital: raw.hospital,
    attending: raw.attending,
    diagnoses: cleanItems(raw.diagnoses, byId, "diagnoses", issues),
    course: cleanItems(raw.course, byId, "course", issues),
    meds,
    homeCare: cleanItems(raw.homeCare, byId, "homeCare", issues),
    followUps: cleanItems(raw.followUps, byId, "followUps", issues),
    warnings: cleanItems<Extracted["warnings"][number]>(raw.warnings, byId, "warnings", issues).map((w) => {
      // Unrecognised action -> the most urgent one. Never quietly downgrade a warning sign.
      const a = String(w.action ?? "").toLowerCase();
      return { ...w, action: a === "go_to_er" || a === "call_doctor" ? a : "call_911" } as Extracted["warnings"][number];
    }),
    terms: Array.isArray(raw.terms) ? [...new Set(raw.terms.map(String))] : [],
  };
}

async function reExtractMed(med: ExtractedMed, lines: Line[]): Promise<Partial<ExtractedMed> | null> {
  const out = await chatJson<{ med?: Partial<ExtractedMed> }>({
    model: MODELS.extract,
    system: SYSTEM,
    user:
      `${numbered(lines)}\n\nYour earlier answer for the medicine "${med.name}" had dose "${med.dose}", ` +
      `which is not written on its source line(s) ${med.sources.join(", ") || "(none)"}. ` +
      `Find that medicine on the papers again and copy the dose exactly. ` +
      `Return ONLY {"med": {...one medicine in the same shape as before...}}.`,
    timeoutMs: 45_000,
    maxTokens: 3000,
  });
  return out.med ?? null;
}

/**
 * Run Extract. `onMsg` receives agent-activity lines for the progress feed (job.message).
 * Throws if the model call fails or returns unusable JSON; the job runner reports that as a failed step.
 */
export async function extract(
  lines: Line[],
  onMsg: (kind: "critique" | "retry" | "info", text: string) => void = () => {},
): Promise<ExtractResult> {
  const t0 = Date.now();
  const byId = new Map(lines.map((l) => [l.id, l]));
  const issues: ExtractIssue[] = [];

  const part = (schema: string) =>
    chatJson<Partial<Extracted>>({
      model: MODELS.extract,
      system: `${SYSTEM}\n\n${schema}`,
      user: numbered(lines),
      timeoutMs: 45_000,
      maxTokens: 6000,
    });
  const [a, b] = await Promise.all([part(PART_MEDS), part(PART_REST)]);
  const data = sanitize({ ...b, ...a }, byId, issues);

  // Dose check: every dose must be on its source line. One re-extract per failing medicine.
  const retriedMeds: string[] = [];
  await Promise.all(
    data.meds.map(async (med, i) => {
      if (doseOnLine(med, byId)) return;
      onMsg("critique", `Dose "${med.dose}" for ${med.name} is not on line ${med.sources.join(", ")}; asking Extract to re-read it`);
      retriedMeds.push(med.generic || med.name);
      try {
        const again = await reExtractMed(med, lines);
        if (again) {
          const fixed: ExtractedMed = {
            ...med,
            ...again,
            generic: String(again.generic ?? med.generic).toLowerCase(),
            sources: cleanSources(again.sources ?? med.sources, byId, `meds[${i}] retry`, issues),
          } as ExtractedMed;
          if (doseOnLine(fixed, byId)) {
            data.meds[i] = fixed;
            onMsg("retry", `${med.name}: dose fixed to "${fixed.dose}"`);
            return;
          }
        }
      } catch (e) {
        onMsg("info", `Re-extract of ${med.name} failed: ${(e as Error).message}`);
      }
      issues.push({ kind: "dose_not_on_line", detail: `${med.name} ${med.dose} (${med.sources.join(", ")})` });
    }),
  );

  return { data, issues, retriedMeds, ms: Date.now() - t0 };
}

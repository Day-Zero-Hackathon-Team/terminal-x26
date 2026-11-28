// Step 5 of the pipeline (BUILD_PLAN section 6): Simplify.
// Four parallel Ultra calls: (stay + follow-ups) · meds · home · (warnings + questions).
// Grade 6, <= 20 words per sentence, every bullet sourced, doses copied exactly,
// conflicts phrased as "check with your care team". Can re-run only some parts, with critique.

import type { Bullet, FollowUp, Line, Lookup, Med, SourceId, Warning, WarningAction } from "@halo/shared";
import type { Extracted } from "./extract.js";
import { expandSource } from "./extract.js";
import { chatJson, MODELS } from "../llm.js";

export type Part = "stayFollow" | "meds" | "home" | "warnQ";

export type Simplified = {
  stay: Bullet[];
  followUps: FollowUp[];
  meds: Bullet[];
  purposes: Record<string, string>;
  home: Bullet[];
  warnings: Warning[];
  questions: string[];
};

export type SimplifyInput = { x: Extracted; lines: Line[]; meds: Med[]; lookups: Record<SourceId, Lookup> };

const STYLE = `You rewrite hospital discharge papers in plain words for a tired patient at home.

Rules:
- Grade 6 reading level. Short sentences, at most 20 words each. Use "you".
- Say only what the given papers say. Do not add advice, causes, reassurance or anything not written there.
- Copy every medicine dose EXACTLY as written (e.g. "12.5 mg", "2 puffs"). Never round or convert.
- Replace jargon with plain words (BID -> two times a day, PO -> by mouth, PRN -> only when you need it).
- Every bullet cites "sources": the ids of the lines it came from (e.g. "p1:L14"), plus any given lookup ids (e.g. "term:BID", "record:carvedilol") it uses.
- If a medicine has a dose conflict, state both doses and say "Check with your care team." Never say which dose is right.
Return ONLY the JSON object asked for.`;

const numbered = (lines: Line[], ids: Set<string>) =>
  lines.filter((l) => ids.has(l.id)).map((l) => `${l.id} ${l.text}`).join("\n");

const idsOf = (items: { sources: SourceId[] }[]) => new Set(items.flatMap((i) => i.sources));

const lookupList = (lookups: Record<SourceId, Lookup>, kinds: Lookup["kind"][]) =>
  Object.entries(lookups)
    .filter(([, l]) => kinds.includes(l.kind))
    .map(([id, l]) => `${id}: ${l.text}`)
    .join("\n");

type RawBullet = { text?: string; sources?: unknown };

function toBullets(raw: unknown, prefix: string, valid: Set<string>): Bullet[] {
  const arr = Array.isArray(raw) ? (raw as RawBullet[]) : [];
  return arr
    .map((b, i) => ({
      id: `${prefix}-${i + 1}`,
      text: String(b.text ?? "").trim(),
      sources: [...new Set((Array.isArray(b.sources) ? b.sources : []).map(String).flatMap(expandSource))].filter((s) => valid.has(s)),
    }))
    .filter((b) => b.text);
}

function feedback(critique?: string[]) {
  return critique?.length
    ? `\n\nYOUR LAST VERSION FAILED THE SAFETY CHECK. Fix these problems:\n- ${critique.join("\n- ")}`
    : "";
}

async function call<T>(schema: string, user: string, critique?: string[]): Promise<T> {
  return chatJson<T>({
    model: MODELS.extract,
    system: `${STYLE}\n\n${schema}`,
    user: user + feedback(critique),
    timeoutMs: 45_000,
    maxTokens: 4000,
  });
}

export async function simplify(
  inp: SimplifyInput,
  only?: Partial<Record<Part, string[]>>,
  prev?: Simplified,
): Promise<Simplified> {
  const { x, lines, meds, lookups } = inp;
  const valid = new Set([...lines.map((l) => l.id), ...Object.keys(lookups)]);
  const want = (p: Part) => !only || p in only;
  const out: Simplified = prev
    ? structuredClone(prev)
    : { stay: [], followUps: [], meds: [], purposes: {}, home: [], warnings: [], questions: [] };

  const jobs: Promise<void>[] = [];

  if (want("stayFollow")) {
    const ids = idsOf([...x.diagnoses, ...x.course, ...x.followUps]);
    jobs.push(
      call<{ stay?: RawBullet[]; followups?: (RawBullet & { who?: string; when?: string; dueDate?: string })[] }>(
        `Return {"stay": [{"text": string, "sources": string[]}], "followups": [{"text": string, "who": string, "when": string, "dueDate"?: "YYYY-MM-DD", "sources": string[]}]}.
"stay": 2-6 bullets on why the patient was in hospital and what happened. "followups": one bullet per visit or test.`,
        `PAPERS:\n${numbered(lines, ids)}\n\nTERMS:\n${lookupList(lookups, ["term"])}`,
        only?.stayFollow,
      ).then((r) => {
        out.stay = toBullets(r.stay, "stay", valid);
        const raw = Array.isArray(r.followups) ? r.followups : [];
        out.followUps = raw
          .map((f, i) => {
            const [b] = toBullets([f], "fu", valid);
            if (!b) return null;
            return {
              ...b,
              id: `fu-${i + 1}`,
              who: String(f.who ?? ""),
              when: String(f.when ?? ""),
              ...(f.dueDate ? { dueDate: String(f.dueDate) } : {}),
            };
          })
          .filter((f): f is FollowUp => f !== null);
      }),
    );
  }

  if (want("meds")) {
    const ids = idsOf(x.meds);
    const medList = meds
      .map(
        (m) =>
          `- ${m.generic} (${m.name}): ${m.dose} ${m.route ?? ""} ${m.freq}, papers say ${m.status}` +
          (m.note ? `, note: ${m.note}` : "") +
          (m.conflict ? `, DOSE CONFLICT: papers ${m.conflict.paper} vs hospital record ${m.conflict.record}` : "") +
          ` [sources: ${m.sources.join(", ")}]`,
      )
      .join("\n");
    jobs.push(
      call<{ meds?: RawBullet[]; purposes?: Record<string, string> }>(
        `Return {"meds": [{"text": string, "sources": string[]}], "purposes": {"<generic>": string}}.
"meds": exactly one bullet per medicine, in the order given. Start with New:, Changed:, or Stop: when the papers say so. Include the exact dose and when to take it.
"purposes": for each generic name, one plain sentence (<= 12 words) on what the medicine is for. This is general drug knowledge, not from the papers; keep it simple and standard.`,
        `PAPERS:\n${numbered(lines, ids)}\n\nMEDICINES:\n${medList}\n\nLOOKUPS:\n${lookupList(lookups, ["term", "record"])}`,
        only?.meds,
      ).then((r) => {
        out.meds = toBullets(r.meds, "meds", valid);
        const p = r.purposes && typeof r.purposes === "object" ? r.purposes : {};
        out.purposes = Object.fromEntries(Object.entries(p).map(([k, v]) => [k.toLowerCase(), String(v).trim()]));
      }),
    );
  }

  if (want("home")) {
    const ids = idsOf(x.homeCare);
    jobs.push(
      call<{ home?: RawBullet[] }>(
        `Return {"home": [{"text": string, "sources": string[]}]}. One bullet per instruction. Split a line with two instructions into two bullets.`,
        `PAPERS:\n${numbered(lines, ids)}\n\nTERMS:\n${lookupList(lookups, ["term"])}`,
        only?.home,
      ).then((r) => {
        out.home = toBullets(r.home, "home", valid);
      }),
    );
  }

  if (want("warnQ")) {
    const warnList = x.warnings.map((w, i) => `${i + 1}. [${w.action}] ${w.text} [sources: ${w.sources.join(", ")}]`).join("\n");
    const ids = idsOf([...x.warnings, ...x.meds]);
    jobs.push(
      call<{ warnings?: (RawBullet & { action?: string })[]; questions?: string[] }>(
        `Return {"warnings": [{"text": string, "action": "call_911"|"go_to_er"|"call_doctor", "sources": string[]}], "questions": string[]}.
"warnings": exactly one bullet per warning sign below, same order, same action. Keep every number and unit. Never drop one.
"questions": 2-4 short questions the patient could ask their doctor, based only on what is unclear or conflicting in the papers.`,
        `PAPERS:\n${numbered(lines, ids)}\n\nWARNING SIGNS:\n${warnList}\n\nDOSE CONFLICTS:\n${
          meds.filter((m) => m.conflict).map((m) => `${m.generic}: papers ${m.conflict!.paper}, record ${m.conflict!.record}`).join("\n") || "none"
        }`,
        only?.warnQ,
      ).then((r) => {
        const raw = Array.isArray(r.warnings) ? r.warnings : [];
        // Keep each warning's own action (map before filtering, so actions never shift onto other warnings).
        out.warnings = raw
          .map((w, i) => {
            const [b] = toBullets([w], "warn", valid);
            if (!b) return null;
            const a = String(w.action ?? "").toLowerCase();
            const action: WarningAction = a === "call_doctor" || a === "go_to_er" ? a : "call_911";
            return { ...b, id: `warn-${i + 1}`, action };
          })
          .filter((w): w is Warning => w !== null);
        out.questions = (Array.isArray(r.questions) ? r.questions : []).map(String).filter(Boolean).slice(0, 4);
      }),
    );
  }

  await Promise.all(jobs);
  return out;
}

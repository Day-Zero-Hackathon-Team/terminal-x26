// POST /api/ask (BUILD_PLAN 6, Q&A): Lightning answers only from the patient's own papers.
// Any cited source that isn't a real line is dropped; no valid source means "ask your care team".

import type { AskResult, DischargeRecord } from "@halo/shared";
import { chatJson, MODELS } from "./llm.js";
import { expandSource } from "./pipeline/extract.js";

export const CARE_TEAM = "Your papers don't say. Please ask your care team.";
export const TOO_SLOW = "I couldn't check your papers in time. Please try again.";

const SYSTEM = `You answer a patient's question using ONLY their hospital discharge papers, given below as numbered lines.

Rules:
- Plain words a 12-year-old understands. At most 3 short sentences.
- Use only what the lines say. Do not add advice, guesses or general medical knowledge.
- Copy any dose exactly as written.
- Cite the ids of the lines you used in "sources" (e.g. "p2:L6").
- If the lines don't answer the question, set "answered": false, "answer": "", "sources": [].
- If the papers list a medicine dose conflict, never say which dose is right; say to check with the care team.

Return ONLY JSON: {"answered": boolean, "answer": string, "sources": string[]}`;

export async function ask(record: DischargeRecord, question: string): Promise<AskResult> {
  const ids = new Set(record.lines.map((l) => l.id));
  // The numbered sheet goes first: it is the same on every call.
  const sheet = record.lines.map((l) => `${l.id} ${l.text}`).join("\n");
  const conflicts = record.meds
    .filter((m) => m.conflict)
    .map((m) => `- ${m.generic}: papers say ${m.conflict!.paper}, hospital record says ${m.conflict!.record}`);
  const user =
    `PAPERS:\n${sheet}\n\n` +
    (conflicts.length ? `DOSE CONFLICTS (do not resolve):\n${conflicts.join("\n")}\n\n` : "") +
    `QUESTION: ${question}`;

  let out: Partial<AskResult>;
  try {
    out = await chatJson<Partial<AskResult>>({ model: MODELS.qa, system: SYSTEM, user, timeoutMs: 8000, maxTokens: 400 });
  } catch (e) {
    const name = (e as Error).name;
    const timedOut = name === "TimeoutError" || name === "AbortError" || /abort|timeout/i.test((e as Error).message);
    return { answered: false, answer: timedOut ? TOO_SLOW : CARE_TEAM, sources: [] };
  }
  const sources = [...new Set((Array.isArray(out.sources) ? out.sources : []).map(String).flatMap(expandSource))].filter((s) =>
    ids.has(s),
  );
  const answer = String(out.answer ?? "").trim();
  if (!out.answered || !answer || sources.length === 0) return { answered: false, answer: CARE_TEAM, sources: [] };

  // Never let an answer about a conflicting medicine stand on its own: code adds the conflict
  // sentence, whatever the model wrote (BUILD_PLAN 5.4, explain_medication rule).
  const text = `${question} ${answer}`.toLowerCase();
  const notes = record.meds
    .filter((m) => m.conflict && (text.includes(m.generic.toLowerCase()) || text.includes(m.name.toLowerCase())))
    .map(
      (m) =>
        `Your papers say ${m.conflict!.paper} of ${m.generic}, but your hospital record says ${m.conflict!.record}. ` +
        `Please check with your care team before your next dose.`,
    );
  const recordSources = record.meds
    .filter((m) => m.conflict && notes.some((n) => n.includes(` of ${m.generic},`)))
    .map((m) => `record:${m.generic}`);
  return { answered: true, answer: [answer, ...notes].join(" "), sources: [...sources, ...recordSources] };
}

// POST /api/warnings/check (BUILD_PLAN 6, Symptom match).
// Keyword match first, then a Lightning fallback that may only PICK from the papers' existing
// warnings, never write new ones. Never diagnoses: it repeats what the papers say, word for word.

import type { DischargeRecord, SymptomResult, Warning, WarningAction } from "@halo/shared";
import { chatJson, MODELS } from "./llm.js";

export const NO_MATCH = "Your papers don't list that. If you're worried, call your care team, or 911 in an emergency.";

// Each group: words in the patient's question -> words that must appear in the warning's paper line.
const GROUPS: { ask: RegExp; paper: RegExp }[] = [
  { ask: /\b(weigh\w*|gain\w*|pound|pounds|lb|lbs|kilo\w*|kg)\b/, paper: /\b(weight|lb|lbs|pound)/ },
  { ask: /\b(breath\w*|breathe|breathing|winded|lie flat|lying flat|can'?t lie)\b/, paper: /\b(breath|lie flat)/ },
  { ask: /\bchest\b/, paper: /\bchest\b/ },
  { ask: /\b(faint\w*|pass(ed)? out|black(ed)? out|collapse\w*)\b/, paper: /\b(faint|pass\w* out)/ },
  { ask: /\b(dizz\w*|lightheaded|light-headed)\b/, paper: /\bdizz/ },
  { ask: /\b(swell\w*|swollen|ankle\w*|leg|legs|feet|puffy)\b/, paper: /\b(swell|ankle|leg)/ },
];

const DAY = /\b(today|yesterday|overnight|since last night|this morning|in a day|in one day|24 hours)\b/;
const WEEK = /\b(week|7 days|seven days)\b/;

const RANK: Record<WarningAction, number> = { call_911: 0, go_to_er: 1, call_doctor: 2 };

const LEAD: Record<WarningAction, string> = {
  call_911: "Your papers say to call 911 if",
  go_to_er: "Your papers say to go to the emergency room if",
  call_doctor: "Your papers say to call your doctor if",
};

const paperText = (r: DischargeRecord, w: Warning) => {
  const byId = new Map(r.lines.map((l) => [l.id, l.text]));
  return w.sources.map((s) => byId.get(s)).filter(Boolean).join(" ") || w.text;
};

function keywordMatch(r: DischargeRecord, symptom: string): Warning[] {
  const q = symptom.toLowerCase();
  let hits = r.warnings.filter((w) => {
    const p = paperText(r, w).toLowerCase();
    return GROUPS.some((g) => g.ask.test(q) && g.paper.test(p));
  });
  // Weight warnings come per day and per week: keep the one matching the time frame the patient gave.
  const weight = hits.filter((w) => /\b(weight|lb|pound)/.test(paperText(r, w).toLowerCase()));
  if (weight.length > 1) {
    const frame = DAY.test(q) ? /\bday\b/ : WEEK.test(q) ? /\bweek\b/ : null;
    const keep = frame ? weight.filter((w) => frame.test(paperText(r, w).toLowerCase())) : weight;
    if (keep.length) hits = hits.filter((w) => !weight.includes(w) || keep.includes(w));
  }
  return hits;
}

async function modelPick(r: DischargeRecord, symptom: string): Promise<Warning[]> {
  const list = r.warnings.map((w) => `${w.id}: ${paperText(r, w)}`).join("\n");
  try {
    const out = await chatJson<{ ids?: string[] }>({
      model: MODELS.qa,
      system:
        'A patient describes a symptom. From the numbered list of warning signs on their discharge papers, pick the ids that clearly describe the same thing. Pick none if unsure. Never add new warnings. Return ONLY JSON {"ids": string[]}.',
      user: `WARNING SIGNS:\n${list}\n\nPATIENT SAYS: ${symptom}`,
      timeoutMs: 6000,
      maxTokens: 200,
    });
    const ids = new Set((out.ids ?? []).map(String));
    return r.warnings.filter((w) => ids.has(w.id));
  } catch {
    return [];
  }
}

export async function checkSymptom(r: DischargeRecord, symptom: string): Promise<SymptomResult> {
  let matched = keywordMatch(r, symptom);
  if (!matched.length) matched = await modelPick(r, symptom);
  if (!matched.length) return { matched: [], action: null, says: NO_MATCH };

  matched = [...matched].sort((a, b) => RANK[a.action] - RANK[b.action]);
  const action = matched[0].action;
  const top = matched.filter((w) => w.action === action);
  const says = `${LEAD[action]}: ${top.map((w) => paperText(r, w).replace(/\.$/, "")).join("; ")}.`;
  return { matched, action, says };
}

// The 8 VoiceOS tools (BUILD_PLAN 4.4). Each handler returns:
//   facts  - everything the model may say (it never sees the card), incl. a `say` sentence
//   blocks - 1-3 glance blocks for the result card
//   event  - what the web app's Voice rail shows (POSTed to /api/voice-event)
// Keep names, args and descriptions in sync with voiceos.integration.json; verify.ts checks.

import { z } from "zod";
import type { Backend } from "./backend.ts";
import { TimeoutError } from "./backend.ts";
import type { DischargeRecord, Med, SourceId, Warning, WarningAction } from "./types.ts";
import { badge, badges, countdown, header, keyValue, list, progressRing, stats, type Block, type ListRow } from "./glance.ts";
import {
  ASK_CARE_TEAM, STATUS_LABEL, clockTime, conflictSentence, doseNote, joinAnd, joinOr, medLabel, spokenDate, titleCase, whenWords,
} from "./format.ts";

export type ToolOutput = {
  facts: Record<string, unknown>;
  blocks: Block[];
  event: { question?: string; answer: string; sources: SourceId[] };
};

export type ToolDef = {
  name: string;
  title: string;
  description: string;
  input: z.ZodRawShape;
  run: (args: any, api: Backend) => Promise<ToolOutput>;
};

const SAY = " Read the `say` field to the user in plain words; don't add medical advice.";

const uniq = (ids: SourceId[]) => [...new Set(ids)];
const lineIds = (ids: SourceId[]) => ids.filter((id) => /^p\d+:L/.test(id));

function statusBadge(m: Med) {
  if (m.conflict) return badge("Check dose", "bad");
  if (m.status === "stopped") return badge("Stopped", "bad");
  if (m.status === "new" || m.status === "changed") return badge(STATUS_LABEL[m.status], "neutral");
  return undefined;
}

function medFacts(m: Med) {
  return {
    name: m.name,
    generic: m.generic,
    dose: m.dose,
    route: m.route,
    howOften: whenWords(m),
    status: m.status,
    note: m.note,
    conflict: conflictSentence(m),
  };
}

// ---------------------------------------------------------------------------

const getDischargeOverview: ToolDef = {
  name: "get_discharge_overview",
  title: "Hospital stay overview",
  description:
    "Use when the user asks why they were in the hospital, when they went home, who their doctors are, or when their follow-up appointments are. Returns the diagnosis in plain words, dates, follow-ups and a medicine count." +
    SAY,
  input: {},
  async run(_args, api) {
    const r = await api.record();
    const counts = { total: r.meds.filter((m) => m.status !== "stopped").length, new: 0, changed: 0, stopped: 0 };
    for (const m of r.meds) if (m.status in counts) (counts as any)[m.status]++;
    // "Why" comes from the plain "stay" section. If it failed the safety check, it's a fallback: say so.
    const stay = r.sections.find((s) => s.key === "stay")?.bullets ?? [];
    const stayFellBack = r.fallbacks.some((f) => f.key === "stay");
    const reason = stay[0]?.text ?? (stayFellBack ? ASK_CARE_TEAM : "Your papers don't give a reason.");
    const next = r.followUps[0];
    const say =
      `${reason} You went home on ${spokenDate(r.discharged) ?? "the date on your papers"}.` +
      (next ? ` Your next visit is with ${next.who}, ${next.when}.` : "") +
      ` You have ${counts.total} medicines: ${counts.new} new and ${counts.changed} changed${counts.stopped ? `, and ${counts.stopped} stopped` : ""}.`;
    const changes = [counts.new && `${counts.new} new`, counts.changed && `${counts.changed} changed`].filter(Boolean).join(", ");
    return {
      facts: {
        say,
        patient: r.patient.name,
        hospital: r.hospital,
        admitted: spokenDate(r.admitted),
        discharged: spokenDate(r.discharged),
        whyInHospital: stay.map((b) => b.text),
        followUps: r.followUps.map((f) => ({ who: f.who, when: f.when, date: spokenDate(f.dueDate), details: f.text })),
        medicines: counts,
      },
      blocks: [
        header("Your hospital stay", { icon: "heart", trailing: r.hospital }),
        keyValue([
          ["Why", reason],
          ["Went home", spokenDate(r.discharged)],
          ["Medicines", `${counts.total}${changes ? ` (${changes})` : ""}`],
          ["Next visit", next && `${next.who}, ${next.when}`],
          ["Then", r.followUps[1] && `${r.followUps[1].who}, ${r.followUps[1].when}`],
        ]),
      ],
      event: { answer: say, sources: uniq([...(stay[0]?.sources ?? []), ...(next?.sources ?? [])]) },
    };
  },
};

const FILTER_TITLE = { all: "Your medicines", new: "New medicines", changed: "Changed medicines", stopped: "Stopped medicines" };

const listMedications: ToolDef = {
  name: "list_medications",
  title: "List medicines",
  description:
    "Use when the user asks what medicines they are on, which medicines are new or changed, or which ones were stopped. Returns each medicine with its dose, how often to take it, and whether it is new, changed, stopped or the same as before." +
    SAY,
  input: {
    filter: z
      .enum(["all", "new", "changed", "stopped"])
      .optional()
      .describe("Which medicines: all (default), new, changed or stopped"),
  },
  async run({ filter = "all" }, api) {
    const meds = await api.meds(filter);
    const shown = filter === "all" ? meds.filter((m) => m.status !== "stopped") : meds;
    const stopped = filter === "all" ? meds.filter((m) => m.status === "stopped") : [];
    const ordered = [...shown, ...stopped];
    const parts = shown.map((m) => (m.status === "stopped" ? titleCase(m.generic) : `${medLabel(m)} ${whenWords(m)}`));
    let say = shown.length
      ? `Your papers list ${shown.length} ${filter === "all" ? "" : filter + " "}medicine${shown.length === 1 ? "" : "s"}: ${joinAnd(parts)}.`
      : `Your papers don't list any ${filter} medicines.`;
    if (stopped.length) say += ` Stopped: ${joinAnd(stopped.map((m) => titleCase(m.generic)))}.`;
    const conflicts = ordered.filter((m) => m.conflict);
    if (conflicts.length) say += ` ${conflicts.map((m) => conflictSentence(m, true)).join(" ")}`;

    const rows: ListRow[] = ordered.map((m) => ({
      title: m.status === "stopped" ? titleCase(m.generic) : medLabel(m),
      subtitle: m.status === "stopped" ? m.keyWarning ?? "Don't take this anymore" : `${whenWords(m)}${m.note ? ` · ${m.note}` : ""}`,
      badge: statusBadge(m),
    }));
    const extra = ordered.length > 6 ? `+${ordered.length - 6} more` : undefined;
    const blocks: Block[] = [header(FILTER_TITLE[filter as keyof typeof FILTER_TITLE], { icon: "list", trailing: extra })];
    if (rows.length) blocks.push(list(rows));
    return {
      facts: { say, filter, medicines: ordered.map(medFacts) },
      blocks,
      event: { question: filter === "all" ? undefined : `${filter} medicines`, answer: say, sources: uniq(ordered.flatMap((m) => lineIds(m.sources))) },
    };
  },
};

const explainMedication: ToolDef = {
  name: "explain_medication",
  title: "Explain a medicine",
  description:
    "Use when the user asks about one specific medicine: what it is for, how much to take, how to take it, its side effects, or why it changed. Also use for 'how much carvedilol do I take'. Flags any dose that doesn't match the hospital record. Never resolve a dose conflict yourself." +
    SAY,
  input: { name: z.string().min(1).describe("Medicine name as the user said it, brand or generic, e.g. furosemide or Lasix") },
  async run({ name }, api) {
    const hit = await api.med(name);
    if (!hit.found) {
      const say = `I couldn't find ${name} on your papers.${hit.matches.length ? ` Did you mean ${joinOr(hit.matches.map(titleCase))}?` : ""} Please ask your care team about any medicine that isn't listed.`;
      return {
        facts: { say, found: false, asked: name, closeMatches: hit.matches },
        blocks: [
          header("Not on your papers", { icon: "x", trailing: name }),
          ...(hit.matches.length ? [list(hit.matches.map((m) => ({ title: titleCase(m), subtitle: "Did you mean this?" })))] : []),
        ],
        event: { question: name, answer: say, sources: [] },
      };
    }
    const m = hit.med;
    const conflict = conflictSentence(m);
    const how = m.status === "stopped" ? "Your papers say to stop taking it." : `Take ${m.dose} ${whenWords(m)}${m.note ? `, ${m.note}` : ""}.`;
    const say = [
      `${titleCase(m.generic)}${m.name.toLowerCase() !== m.generic.toLowerCase() ? ` (${m.name})` : ""}: ${m.plain}`,
      conflict ?? how,
      m.keyWarning,
    ].filter(Boolean).join(" ");
    const blocks: Block[] = [
      header(m.status === "stopped" ? `${titleCase(m.generic)} (stopped)` : medLabel(m), {
        icon: "note",
        trailing: STATUS_LABEL[m.status],
      }),
      keyValue([
        ["What it's for", m.plain],
        ["How to take", conflict ? "Check dose with your care team" : m.status === "stopped" ? "Don't take it" : `${m.dose} ${whenWords(m)}`],
        ["Was", m.status === "changed" ? m.note : undefined],
        ["Side effects", m.sideEffects.slice(0, 3).join(", ")],
        ["Watch for", m.keyWarning],
      ]),
    ];
    if (conflict) blocks.push(badges([{ text: `Papers: ${m.conflict!.paper}`, tone: "bad" }, { text: `Record: ${m.conflict!.record}`, tone: "bad" }, { text: "Check with care team", tone: "bad" }]));
    return {
      facts: { say, found: true, ...medFacts(m), purpose: m.plain, sideEffects: m.sideEffects.slice(0, 3), keyWarning: m.keyWarning },
      blocks,
      event: { question: name, answer: say, sources: uniq(m.sources) },
    };
  },
};

function nowFor(when: "now" | "tonight" | "tomorrow"): Date {
  const now = new Date();
  if (when === "tonight") {
    const evening = new Date(now);
    evening.setHours(17, 0, 0, 0);
    return now > evening ? now : evening;
  }
  if (when === "tomorrow") {
    const t = new Date(now);
    t.setDate(t.getDate() + 1);
    t.setHours(0, 0, 0, 0);
    return t;
  }
  return now;
}

const whatsDue: ToolDef = {
  name: "whats_due",
  title: "What's due next",
  description:
    "Use when the user asks what medicine is due now, tonight or tomorrow, what to take next, or when their next dose is. Returns the next dose time, the medicines due then, and any missed earlier doses." +
    SAY,
  input: {
    when: z.enum(["now", "tonight", "tomorrow"]).optional().describe("now (default), tonight, or tomorrow"),
  },
  async run({ when = "now" }, api) {
    const n = await api.next(nowFor(when).toISOString());
    const at = clockTime(n.at);
    const medsSay = joinAnd(n.meds.map((m) => `${medLabel(m)}${doseNote(m) ? ` ${doseNote(m)}` : ""}`));
    let say = `Your next medicines are at ${at}, ${n.slot === "bedtime" ? "at bedtime" : `in the ${n.slot}`}: ${medsSay}.`;
    if (n.overdue.length) say += ` You haven't logged ${joinAnd(n.overdue.map((m) => titleCase(m.generic)))} from earlier.`;
    const conflicts = n.meds.filter((m) => m.conflict);
    if (conflicts.length) say += ` ${conflicts.map((m) => conflictSentence(m, true)).join(" ")}`;
    const rows: ListRow[] = [
      ...n.overdue.map((m) => ({ title: medLabel(m), subtitle: "From earlier, not logged", badge: badge("Overdue", "bad") })),
      ...n.meds.map((m) => ({ title: medLabel(m), subtitle: doseNote(m) ?? `${titleCase(n.slot)} dose`, badge: m.conflict ? badge("Check dose", "bad") : undefined })),
    ];
    const label = `${titleCase(n.slot)} dose at ${at}`;
    return {
      facts: {
        say,
        slot: n.slot,
        at: n.at,
        atLocal: at,
        due: n.meds.map(medFacts),
        overdue: n.overdue.map((m) => medFacts(m)),
      },
      blocks: [countdown(n.at, label), ...(rows.length ? [list(rows)] : [])],
      event: { question: `what's due ${when}`, answer: say, sources: uniq([...n.meds, ...n.overdue].flatMap((m) => lineIds(m.sources))) },
    };
  },
};

const explainTerm: ToolDef = {
  name: "explain_term",
  title: "Explain a medical word",
  description:
    "Use when the user asks what a medical word or abbreviation on their papers means, like BID, PRN, qHS, CHF or NSAID." + SAY,
  input: { term: z.string().min(1).describe("The word or abbreviation, e.g. BID") },
  async run({ term }, api) {
    const t = await api.term(term.trim());
    if (!t) {
      const say = `I don't have a meaning for ${term}. Please ask your care team.`;
      return {
        facts: { say, found: false, term },
        blocks: [header(`"${term}"`, { icon: "note", trailing: "Not found" })],
        event: { question: term, answer: say, sources: [] },
      };
    }
    const say = `${t.term} means ${t.plain.replace(/\.$/, "").toLowerCase()}.`;
    return {
      facts: { say, found: true, term: t.term, meaning: t.meaning, plain: t.plain },
      blocks: [header(t.term, { icon: "note", trailing: "Medical word" }), keyValue([["Means", t.plain], ["Short for", t.meaning]])],
      event: { question: term, answer: say, sources: [`term:${t.term}`] },
    };
  },
};

const ACTION_LEAD: Record<WarningAction, string> = {
  call_911: "Your papers say to call 911 if you have this",
  go_to_er: "Your papers say to go to the emergency room if you have this",
  call_doctor: "Your papers say to call your doctor if you have this",
};
const ACTION_TITLE: Record<WarningAction, string> = {
  call_911: "Call 911",
  go_to_er: "Go to the emergency room",
  call_doctor: "Call your doctor",
};
const SEVERITY: WarningAction[] = ["call_911", "go_to_er", "call_doctor"];

/** A warning's wording as printed on the papers (its p-source lines), falling back to the plain text. */
export function paperWording(r: DischargeRecord) {
  const byId = new Map(r.lines.map((l) => [l.id, l.text]));
  return (w: Warning) =>
    w.sources.map((s) => byId.get(s)).filter(Boolean).join(" ").replace(/\.$/, "") || w.text.replace(/\.$/, "");
}

const checkSymptom: ToolDef = {
  name: "check_symptom",
  title: "Check a symptom",
  description:
    "Use when the user describes a symptom or change in how they feel, like weight gain, shortness of breath, chest pain, swelling or dizziness, or asks if something is bad. Returns what their papers say to do, word for word. Never diagnose." +
    SAY,
  input: { symptom: z.string().min(1).describe("The symptom in the user's words, e.g. 'gained 3 pounds since yesterday'") },
  async run({ symptom }, api) {
    const res = await api.checkWarnings(symptom);
    const matched: Warning[] = res.matched ?? [];
    if (!matched.length) {
      const say = "Your papers don't list that. If you're worried, call your care team, or 911 in an emergency.";
      return {
        facts: { say, matched: false, symptom },
        blocks: [header("Not on your warning list", { icon: "phone" }), badges([{ text: "Worried? Call care team", tone: "neutral" }, { text: "Emergency? Call 911", tone: "bad" }])],
        event: { question: symptom, answer: say, sources: [] },
      };
    }
    // Most urgent first; the lead sentence uses the most urgent action.
    const sorted = [...matched].sort((a, b) => SEVERITY.indexOf(a.action) - SEVERITY.indexOf(b.action));
    const action = sorted[0].action;
    // Quote the paper wording (the warning's source lines), not the plain rewrite, so it's word for word.
    const paper = paperWording(await api.record());
    const quote = (ws: Warning[]) => ws.map((w) => paper(w)).join('", or "');
    const others = sorted.filter((m) => m.action !== action);
    const say =
      `${ACTION_LEAD[action]}: "${quote(sorted.filter((m) => m.action === action))}".` +
      (others.length ? ` They also say to ${ACTION_TITLE[others[0].action].toLowerCase()} for: "${quote(others)}".` : "");
    return {
      facts: {
        say,
        matched: true,
        symptom,
        action,
        paperSays: sorted.map((m) => ({ paper: paper(m), plain: m.text, action: m.action, sources: m.sources })),
      },
      blocks: [
        header(ACTION_TITLE[action], { icon: action === "call_doctor" ? "phone" : "bolt", trailing: "From your papers" }),
        list(sorted.map((m) => ({ title: m.text, subtitle: `Papers: ${paper(m)}`, badge: badge(ACTION_TITLE[m.action], m.action === "call_doctor" ? "neutral" : "bad") }))),
      ],
      event: { question: symptom, answer: say, sources: uniq(sorted.flatMap((m) => m.sources)) },
    };
  },
};

const askDischargePapers: ToolDef = {
  name: "ask_discharge_papers",
  title: "Ask your papers",
  description:
    "Use when the user asks any other question about their discharge papers or home care that the other Halo tools don't cover, like 'Can I drink alcohol?', 'Can I shower?', 'Can I drive?', or diet and activity questions. Answers only from the papers, with the source lines." +
    SAY,
  input: { question: z.string().min(1).describe("The user's question in their own words") },
  async run({ question }, api) {
    let res;
    try {
      res = await api.ask(question);
    } catch (err) {
      if (err instanceof TimeoutError) {
        return {
          facts: { say: err.message, answered: false, question },
          blocks: [header("Couldn't check in time", { icon: "timer", trailing: "Try again" })],
          event: { question, answer: err.message, sources: [] },
        };
      }
      throw err;
    }
    const record = await api.record();
    const byId = new Map(record.lines.map((l) => [l.id, l]));
    // Only quote ids that really exist on the sheet. No valid source -> care team.
    const quotes = (res.sources ?? []).map((id) => byId.get(id)).filter((l): l is NonNullable<typeof l> => !!l);
    const answered = res.answered && quotes.length > 0 && !!res.answer;
    const say = answered ? res.answer : ASK_CARE_TEAM;
    return {
      facts: { say, answered, question, sourceLines: answered ? quotes.map((l) => ({ id: l.id, text: l.text })) : [] },
      blocks: answered
        ? [
            header("From your papers", { icon: "file", trailing: `${quotes.length} line${quotes.length === 1 ? "" : "s"}` }),
            list(quotes.map((l) => ({ title: l.text, trailing: `Page ${l.page}, line ${l.n}` }))),
          ]
        : [header("Your papers don't say", { icon: "note" }), badges([{ text: "Ask your care team", tone: "neutral" }])],
      event: { question, answer: say, sources: answered ? quotes.map((l) => l.id) : [] },
    };
  },
};

/** "now", "", ISO, "8:15 pm", "20:15", "8 pm", "30 minutes ago". Throws on nonsense. */
export function parseTakenAt(input: string | undefined, now = new Date()): Date {
  const s = (input ?? "").trim().toLowerCase();
  if (!s || s === "now" || s === "just now" || s === "right now") return now;
  const ago = s.match(/^(\d+)\s*(min|minute|minutes|hour|hours|hr|hrs)\s+ago$/);
  if (ago) return new Date(now.getTime() - Number(ago[1]) * (ago[2].startsWith("h") ? 3_600_000 : 60_000));
  const clock = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?$/);
  if (clock) {
    let h = Number(clock[1]);
    const m = Number(clock[2] ?? 0);
    const mer = clock[3]?.[0];
    if (h > 23 || m > 59 || (mer && (h < 1 || h > 12))) throw new Error(`"${input}" isn't a time I understand. Try "now" or "8:15 PM".`);
    if (mer === "p" && h < 12) h += 12;
    if (mer === "a" && h === 12) h = 0;
    const d = new Date(now);
    d.setHours(h, m, 0, 0);
    if (d.getTime() > now.getTime() + 5 * 60_000) d.setDate(d.getDate() - 1); // "11 pm" said at 1 am = last night
    return d;
  }
  const iso = Date.parse(input!);
  if (!Number.isNaN(iso)) return new Date(iso);
  throw new Error(`"${input}" isn't a time I understand. Try "now" or "8:15 PM".`);
}

const logDose: ToolDef = {
  name: "log_dose",
  title: "Log a dose",
  description:
    "Use when the user says they just took, or already took, a medicine and wants it recorded, like 'I just took my carvedilol'. Records the dose and returns how many of today's doses are done. Asks the user to confirm first." +
    SAY,
  input: {
    medication: z.string().min(1).describe("Generic name of the medicine taken, lowercase, e.g. carvedilol"),
    time: z.string().optional().describe("When it was taken: 'now' (default) or a clock time like '8:15 PM'"),
  },
  async run({ medication, time }, api) {
    // The user may have edited both values on the confirmation card: validate again.
    const hit = await api.med(medication);
    if (!hit.found) {
      throw new Error(`${medication} isn't on your papers, so I didn't log it.${hit.matches.length ? ` Did you mean ${joinOr(hit.matches.map(titleCase))}?` : ""}`);
    }
    const m = hit.med;
    // Writing to the dose log needs a confident match, not a fuzzy guess ("lol" -> carvedilol).
    const asked = medication.toLowerCase().replace(/[^a-z0-9]/g, "");
    const keys = [m.generic, m.name].map((k) => k.toLowerCase().replace(/[^a-z0-9]/g, ""));
    if (!keys.some((k) => k === asked || (asked.length >= 4 && (k.startsWith(asked) || asked.startsWith(k))))) {
      throw new Error(`I'm not sure which medicine "${medication}" is, so I didn't log it. Did you mean ${titleCase(m.generic)}?`);
    }
    if (m.status === "stopped") {
      throw new Error(`Your papers say ${titleCase(m.generic)} was stopped, so I didn't log it. Please check with your care team before taking it.`);
    }
    const takenAt = parseTakenAt(time);
    const { log, adherence } = await api.logDose({ generic: m.generic, takenAt: takenAt.toISOString() });
    const left = Math.max(0, adherence.due - adherence.taken);
    let say = `Logged ${medLabel(m)} at ${clockTime(log.takenAt)}. That's ${adherence.taken} of ${adherence.due} doses today${left ? `, ${left} to go` : ", all done"}.`;
    const conflict = conflictSentence(m);
    if (conflict) say += ` ${conflict}`;
    return {
      facts: { say, logged: true, medication: m.generic, dose: m.dose, takenAt: log.takenAt, slot: log.slot, adherence },
      blocks: [
        progressRing(adherence.taken, adherence.due, "Doses today", left ? "neutral" : "good"),
        stats([
          { label: "Taken today", value: `${adherence.taken} of ${adherence.due}` },
          { label: "Logged", value: `${titleCase(m.generic)} ${clockTime(log.takenAt)}` },
        ]),
        ...(conflict ? [badges([{ text: "Check dose with team", tone: "bad" }])] : []),
      ],
      event: { question: `took ${m.generic}`, answer: say, sources: lineIds(m.sources) },
    };
  },
};

export const TOOLS: ToolDef[] = [
  getDischargeOverview,
  listMedications,
  explainMedication,
  whatsDue,
  explainTerm,
  checkSymptom,
  askDischargePapers,
  logDose,
];

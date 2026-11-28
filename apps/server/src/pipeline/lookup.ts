// Step 4 of the pipeline (BUILD_PLAN section 6): Lookup. Code only, no model.
// - times from freq (daily -> morning, BID -> morning + evening, ...)
// - hospital-record match + diff -> recordStatus, conflict, recordOnlyMeds
// - term: and record: entries for the "Where does this come from?" panel

import type { Lookup, Med, RecordOnlyMed, RecordStatus, Slot, SourceId } from "@halo/shared";
import type { Extracted, ExtractedMed } from "./extract.js";
import { activeMeds, aliasToGeneric, findPatient, lookupTerms, type RecordMed } from "../reference/local.js";

export type LookupResult = {
  meds: Med[];
  lookups: Record<SourceId, Lookup>;
  recordOnlyMeds: RecordOnlyMed[];
  matchedRecordId?: string;
  /** Activity-feed notes (unknown frequency, no record match...) */
  notes: string[];
};

/** Slots from the frequency as written. Unknown frequencies return [] and a note. */
export function timesFromFreq(freq: string): Slot[] {
  const f = freq.toLowerCase();
  if (/\bprn\b|as needed|if needed/.test(f)) return ["as_needed"];
  if (/\bqid\b|four times|4 times/.test(f)) return ["morning", "midday", "evening", "bedtime"];
  if (/\btid\b|three times|3 times/.test(f)) return ["morning", "midday", "evening"];
  if (/\bbid\b|twice|two times|2 times|q12h/.test(f)) return ["morning", "evening"];
  if (/\bqhs\b|bedtime|at night|nightly/.test(f)) return ["bedtime"];
  if (/\bqpm\b|evening/.test(f)) return ["evening"];
  if (/\bqam\b|\bqd\b|daily|once a day|every day|morning|q24h/.test(f)) return ["morning"];
  return [];
}

const squash = (s?: string) => (s ?? "").toLowerCase().replace(/\s+/g, "");

function generic(m: ExtractedMed): string {
  return aliasToGeneric(m.generic) ?? aliasToGeneric(m.name) ?? m.generic;
}

function recordStatusFor(m: ExtractedMed, rec: RecordMed | undefined, haveRecord: boolean): { status?: RecordStatus; conflict?: Med["conflict"] } {
  if (!haveRecord) return {};
  if (!rec) return { status: m.status === "new" ? "new" : "not_in_record" };
  if (m.status === "stopped") return { status: "stopped" };
  if (squash(rec.dose) === squash(m.dose)) return { status: "same" };
  // Dose differs from the record. If the papers say it changed, that's expected; otherwise it's a conflict.
  if (m.status === "changed") return { status: "changed" };
  return { status: "changed", conflict: { paper: m.dose, record: rec.dose ?? "unknown" } };
}

export function lookup(x: Extracted): LookupResult {
  const notes: string[] = [];
  const lookups: Record<SourceId, Lookup> = {};

  // Hospital record
  const name = x.patient.name.trim().split(/\s+/);
  const patient = findPatient({ dob: x.patient.dob, first: name[0], last: name[name.length - 1] });
  const record = patient ? activeMeds(patient.Id) : { meds: [], asOf: "" };
  if (patient) notes.push(`Matched hospital record ${patient.Id} (${patient.FIRST} ${patient.LAST}), ${record.meds.length} medicines`);
  else notes.push("No hospital record matched this patient; skipping the record comparison");
  const byGeneric = new Map(record.meds.map((m) => [m.generic.toLowerCase(), m]));

  const meds: Med[] = x.meds.map((m) => {
    const g = generic(m);
    const rec = byGeneric.get(g);
    const { status, conflict } = recordStatusFor(m, rec, Boolean(patient));
    const times = m.status === "stopped" ? [] : timesFromFreq(m.freq);
    if (m.status !== "stopped" && !times.length) notes.push(`Couldn't tell when to take ${m.name} ("${m.freq}"); left off the schedule`);
    const sources: SourceId[] = [...m.sources];
    if (rec) {
      const id = `record:${g}`;
      lookups[id] = { kind: "record", label: `Hospital record: ${g}`, text: `${g} ${rec.dose ?? ""} ${rec.freq ?? ""}`.trim() + (record.asOf ? ` (record as of ${record.asOf})` : "") };
      sources.push(id);
    }
    return {
      name: m.name,
      generic: g,
      dose: m.dose,
      route: m.route,
      freq: m.freq,
      status: m.status,
      ...(status ? { recordStatus: status } : {}),
      note: m.note,
      times,
      plain: "", // written by Simplify
      sideEffects: [], // from drug_reference.db once packages/db lands
      ...(conflict ? { conflict } : {}),
      sources,
    };
  });

  for (const c of meds.filter((m) => m.conflict))
    notes.push(`Dose conflict: ${c.generic} is ${c.conflict!.paper} on the papers but ${c.conflict!.record} in the hospital record`);

  const onPaper = new Set(meds.map((m) => m.generic));
  const recordOnlyMeds: RecordOnlyMed[] = record.meds
    .filter((r) => !onPaper.has(r.generic.toLowerCase()))
    .map((r) => {
      const id = `record:${r.generic}`;
      lookups[id] = { kind: "record", label: `Hospital record: ${r.generic}`, text: `${r.generic} ${r.dose ?? ""} ${r.freq ?? ""}`.trim() + (record.asOf ? ` (record as of ${record.asOf})` : "") };
      return { generic: r.generic, dose: r.dose, sources: [id] };
    });
  if (recordOnlyMeds.length) notes.push(`In the hospital record but not on the papers: ${recordOnlyMeds.map((r) => r.generic).join(", ")}`);

  // Terms
  for (const t of lookupTerms(x.terms)) lookups[`term:${t.term}`] = { kind: "term", label: t.term, text: `${t.meaning}: ${t.plain_language}` };

  return { meds, lookups, recordOnlyMeds, matchedRecordId: patient?.Id, notes };
}

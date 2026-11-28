// Local stand-in for packages/db (BUILD_PLAN 4.2), same function names, so Lookup can be swapped to the
// real SQLite module with one import change. Data: data/hospital_record*.json + the small term table below.
// TODO(dilan): replace with `import * as db from "@halo/db"` once packages/db lands.

import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ROOT } from "../store.js";

export type TermRow = { term: string; category: string; meaning: string; plain_language: string };
export type PatientRow = { Id: string; FIRST: string; LAST: string; BIRTHDATE: string };
export type RecordMed = { generic: string; dose?: string; freq?: string };

// Abbreviations and jargon that appear on discharge papers. Plain words are grade-6.
const TERMS: [string, string, string, string][] = [
  ["BID", "dosing", "twice daily", "two times a day"],
  ["TID", "dosing", "three times daily", "three times a day"],
  ["QID", "dosing", "four times daily", "four times a day"],
  ["QD", "dosing", "once daily", "once a day"],
  ["qHS", "dosing", "at bedtime", "at bedtime"],
  ["qAM", "dosing", "every morning", "every morning"],
  ["PRN", "dosing", "as needed", "only when you need it"],
  ["PO", "dosing", "by mouth", "swallow it"],
  ["SL", "dosing", "sublingual", "under your tongue"],
  ["IV", "procedure", "intravenous", "through a needle in a vein"],
  ["mcg", "dosing", "microgram", "a very small unit of medicine"],
  ["NC", "procedure", "nasal cannula", "a thin oxygen tube in your nose"],
  ["O2", "procedure", "oxygen", "oxygen"],
  ["nebs", "procedure", "nebulizer treatments", "breathing medicine turned into a mist"],
  ["abx", "procedure", "antibiotics", "medicine that kills germs"],
  ["CHF", "condition", "congestive heart failure", "your heart does not pump as well as it should"],
  ["HFrEF", "condition", "heart failure with reduced ejection fraction", "a weak heart pump"],
  ["EF", "condition", "ejection fraction", "how much blood your heart pumps with each beat"],
  ["CAD", "condition", "coronary artery disease", "narrow heart arteries"],
  ["PCI", "procedure", "percutaneous coronary intervention", "a procedure to open a heart artery, often with a stent"],
  ["COPD", "condition", "chronic obstructive pulmonary disease", "a long-term lung disease that makes it hard to breathe"],
  ["RLL", "condition", "right lower lobe", "the bottom part of your right lung"],
  ["CXR", "procedure", "chest x-ray", "a picture of your chest"],
  ["SOB", "condition", "shortness of breath", "hard to breathe"],
  ["HTN", "condition", "hypertension", "high blood pressure"],
  ["DM", "condition", "diabetes mellitus", "diabetes, high blood sugar"],
  ["NSAID", "dosing", "nonsteroidal anti-inflammatory drug", "pain pills like ibuprofen and naproxen"],
  ["BMP", "procedure", "basic metabolic panel", "a blood test for kidneys and salts"],
  ["ED", "procedure", "emergency department", "the emergency room"],
  ["ER", "procedure", "emergency room", "the emergency room"],
  ["s/p", "condition", "status post", "after having"],
  ["d/c", "dosing", "discontinued", "stopped"],
  ["Pt", "condition", "patient", "you"],
  ["w/", "condition", "with", "with"],
];

const ALIASES: Record<string, string> = {
  lasix: "furosemide",
  coreg: "carvedilol",
  plavix: "clopidogrel",
  crestor: "rosuvastatin",
  nitrostat: "nitroglycerin",
  aleve: "naproxen",
  spiriva: "tiotropium",
  ventolin: "albuterol",
  proair: "albuterol",
  zithromax: "azithromycin",
  glucophage: "metformin",
  zestril: "lisinopril",
};

export function aliasToGeneric(name: string): string | undefined {
  return ALIASES[name.toLowerCase().trim()];
}

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9/]/g, "").replace(/s$/, "");

export function lookupTerms(tokens: string[]): TermRow[] {
  const want = new Set(tokens.map(norm));
  return TERMS.filter(([t]) => want.has(norm(t))).map(([term, category, meaning, plain_language]) => ({
    term,
    category,
    meaning,
    plain_language,
  }));
}

type LocalRecord = { patient: { name: string; dob: string; mrn: string }; asOf: string; meds: RecordMed[] };

function records(): LocalRecord[] {
  const dir = resolve(ROOT, "data");
  return readdirSync(dir)
    .filter((f) => /^hospital_record.*\.json$/.test(f))
    .map((f) => JSON.parse(readFileSync(resolve(dir, f), "utf8")) as LocalRecord);
}

/** Match on date of birth plus last name, case-insensitive (BUILD_PLAN 4.2). */
export function findPatient(p: { dob?: string; first?: string; last?: string }): PatientRow | null {
  if (!p.dob || !p.last) return null;
  const last = p.last.toLowerCase().replace(/\d+$/, "");
  const hit = records().find(
    (r) => r.patient.dob === p.dob && r.patient.name.toLowerCase().split(/\s+/).pop() === last,
  );
  if (!hit) return null;
  const [first, ...rest] = hit.patient.name.split(/\s+/);
  return { Id: hit.patient.mrn, FIRST: first, LAST: rest.join(" "), BIRTHDATE: hit.patient.dob };
}

export function activeMeds(patientId: string): { meds: RecordMed[]; asOf: string } {
  const r = records().find((x) => x.patient.mrn === patientId);
  return { meds: r?.meds ?? [], asOf: r?.asOf ?? "" };
}

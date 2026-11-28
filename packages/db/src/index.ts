// BUILD_PLAN 4.2: the only way the server touches the three reference DBs. Fixed lookups, never model-written SQL.

import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { DB_FILES, DB_KEYS, type DbKey, isSeeded, resolveDbDir, seeding } from "./seed.js";

export { DB_FILES, DB_KEYS, type DbKey, resolveDbDir, seedMissing, seeding } from "./seed.js";

export type Ready = { ready: boolean; rows: number; seededAt?: string; seeding?: boolean };
export type DrugRow = {
  id: string;
  generic_name: string;
  brand_names: string;
  purpose: string;
  side_effects: string;
  warnings: string;
  boxed_warning: string;
  route: string;
  openfda_set_id: string;
  plain_purpose: string | null;
};
export type TermRow = { term: string; category: string; meaning: string; plain_language: string };
export type PatientRow = { Id: string; FIRST: string; LAST: string; BIRTHDATE: string; GENDER?: string };
export type RecordMed = { generic: string; dose?: string; freq?: string; description: string; start: string; stop: string };

let dir = resolveDbDir();
const open: Partial<Record<DbKey, DatabaseSync>> = {};

/** Point at DB_DIR. Files are opened lazily, so DBs that finish seeding after boot are picked up. */
export function openDbs(d?: string): void {
  for (const k of DB_KEYS) open[k]?.close(), delete open[k];
  dir = resolveDbDir(d);
}

/** Close and forget one DB (after a reseed replaces the file). */
export function reopen(key: DbKey): void {
  open[key]?.close();
  delete open[key];
  if (key === "terms") termCache = null;
}

function db(key: DbKey): DatabaseSync | null {
  if (open[key]) return open[key]!;
  if (seeding.has(key)) return null;
  const file = join(dir, DB_FILES[key]);
  if (!isSeeded(file)) return null;
  // drug_reference is the one writable DB (the plain_purpose cache).
  open[key] = new DatabaseSync(file, { readOnly: key !== "drugs" });
  return open[key]!;
}

function meta(d: DatabaseSync, key: string): string | undefined {
  return (d.prepare("SELECT value FROM meta WHERE key = ?").get(key) as { value?: string } | undefined)?.value;
}

export function status(): Record<DbKey, Ready> {
  const table: Record<DbKey, string> = { drugs: "drugs", terms: "terms", hospital: "patients" };
  const out = {} as Record<DbKey, Ready>;
  for (const k of DB_KEYS) {
    const d = db(k);
    if (!d) {
      out[k] = { ready: false, rows: 0, ...(seeding.has(k) ? { seeding: true } : {}) };
      continue;
    }
    const rows = (d.prepare(`SELECT COUNT(*) AS n FROM ${table[k]}`).get() as { n: number }).n;
    out[k] = { ready: true, rows, seededAt: meta(d, "seeded_at") };
  }
  return out;
}

// ---------- drug_reference ----------

/** Matches generic_name or drug_aliases, case-insensitive. Unknown names are left out. */
export function lookupDrugs(names: string[]): DrugRow[] {
  const d = db("drugs");
  if (!d) return [];
  const byGeneric = d.prepare("SELECT * FROM drugs WHERE generic_name = ?");
  const byAlias = d.prepare("SELECT d.* FROM drug_aliases a JOIN drugs d ON d.generic_name = a.generic_name WHERE a.alias = ?");
  const seen = new Set<string>();
  const out: DrugRow[] = [];
  for (const raw of names) {
    const n = raw.trim().toLowerCase();
    if (!n) continue;
    const row = (byGeneric.get(n) ?? byAlias.get(n)) as DrugRow | undefined;
    if (row && !seen.has(row.generic_name)) seen.add(row.generic_name), out.push({ ...row });
  }
  return out;
}

/** Brand or spelling variant → generic, if the DB knows it. */
export function aliasToGeneric(name: string): string | undefined {
  return lookupDrugs([name])[0]?.generic_name;
}

/** The one write: cache the model's plain-language sentence for a drug. */
export function setPlainPurpose(generic: string, text: string): void {
  db("drugs")?.prepare("UPDATE drugs SET plain_purpose = ? WHERE generic_name = ?").run(text, generic.trim().toLowerCase());
}

// ---------- medical_terms ----------

const normTerm = (t: string) => t.toLowerCase().replace(/[^a-z0-9/]/g, "").replace(/s$/, "");
let termCache: Map<string, TermRow> | null = null;

/** Terms whose normalised form matches a token from the papers ("BID", "nebs", "d/c"...). */
export function lookupTerms(tokens: string[]): TermRow[] {
  const d = db("terms");
  if (!d) return [];
  if (!termCache) {
    termCache = new Map();
    for (const r of d.prepare("SELECT term, category, meaning, plain_language FROM terms").all() as TermRow[]) {
      const k = normTerm(r.term);
      if (k && !termCache.has(k)) termCache.set(k, { ...r });
    }
  }
  const seen = new Set<string>();
  const out: TermRow[] = [];
  for (const t of tokens) {
    const hit = termCache.get(normTerm(t));
    if (hit && !seen.has(hit.term)) seen.add(hit.term), out.push(hit);
  }
  return out;
}

// ---------- hospital_records ----------

/** "03/14/1951" or "1951-03-14" → "1951-03-14". */
function normDob(dob: string): string {
  const s = dob.trim();
  const us = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (us) return `${us[3]}-${us[1].padStart(2, "0")}-${us[2].padStart(2, "0")}`;
  return s.slice(0, 10);
}

const stripDigits = (s: string) => s.trim().toLowerCase().replace(/\d+$/, "");

/** Match on BIRTHDATE plus LAST (Synthea's trailing digits stripped), case-insensitive; FIRST breaks ties. */
export function findPatient(p: { dob?: string; first?: string; last?: string }): PatientRow | null {
  const d = db("hospital");
  if (!d || !p.dob || !p.last) return null;
  const last = stripDigits(p.last);
  const hits = (d.prepare("SELECT Id, FIRST, LAST, BIRTHDATE, GENDER FROM patients WHERE BIRTHDATE = ?").all(normDob(p.dob)) as PatientRow[]).filter(
    (r) => stripDigits(r.LAST) === last,
  );
  if (!hits.length) return null;
  const first = p.first ? stripDigits(p.first) : "";
  return { ...(hits.find((r) => first && stripDigits(r.FIRST) === first) ?? hits[0]) };
}

/** Medications active on asOf (START <= asOf, STOP empty or after), newest first. */
export function activeMeds(patientId: string, asOf: string = new Date().toISOString().slice(0, 10)): RecordMed[] {
  const d = db("hospital");
  if (!d) return [];
  const day = asOf.slice(0, 10);
  const rows = d
    .prepare(
      `SELECT START, STOP, DESCRIPTION, SIG FROM medications
       WHERE PATIENT = ? AND substr(START, 1, 10) <= ? AND (STOP IS NULL OR STOP = '' OR substr(STOP, 1, 10) > ?)
       ORDER BY START DESC`,
    )
    .all(patientId, day, day) as { START: string; STOP: string; DESCRIPTION: string; SIG: string | null }[];
  return rows.map((r) => {
    const { generic, dose } = parseSyntheaMed(r.DESCRIPTION);
    return { generic, ...(dose ? { dose } : {}), ...(r.SIG ? { freq: r.SIG } : {}), description: r.DESCRIPTION, start: r.START, stop: r.STOP ?? "" };
  });
}

const UNIT = String.raw`(?:MG|MCG|G|ML|UNT|MEQ|%|PUFFS?|ACTUAT|HR|MG\/ML|MG\/ACTUAT|UNT\/ML|MCG\/ACTUAT)`;

/**
 * "carvedilol 25 MG Oral Tablet" → { generic: "carvedilol", dose: "25 mg" }
 * "24 HR Metformin hydrochloride 500 MG Extended Release Oral Tablet" → { generic: "metformin", dose: "500 mg" }
 */
export function parseSyntheaMed(description: string): { generic: string; dose?: string } {
  let s = description.replace(/\[[^\]]*\]/g, " ").replace(/\bNDA\d+\b/g, " ").replace(/\s+/g, " ").trim();
  // Leading package quantities: "24 HR", "10 ML", "200 ACTUAT".
  const lead = new RegExp(String.raw`^(?:[\d.]+\s*${UNIT}\s+)+`, "i");
  s = s.replace(lead, "");
  const m = s.match(new RegExp(String.raw`^(.*?)\s+([\d.]+\s*${UNIT})(?=\s|$)`, "i"));
  const name = (m ? m[1] : s).toLowerCase().replace(/\s+(hydrochloride|hcl)\b/g, "").trim();
  return { generic: name, ...(m ? { dose: m[2].toLowerCase().replace(/\s+/g, " ") } : {}) };
}

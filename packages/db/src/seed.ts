// BUILD_PLAN 4.3: build any missing reference DB into DB_DIR.
// Same three datasets the day-one project loaded into Zetaris (day-one/data/download_datasets.py),
// now as SQLite files: openFDA drug labels, the hand-made terms CSV, and Synthea sample records.

import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { strFromU8, unzipSync } from "fflate";

export const DB_FILES = { drugs: "drug_reference.db", terms: "medical_terms.db", hospital: "hospital_records.db" } as const;
export type DbKey = keyof typeof DB_FILES;
export const DB_KEYS = Object.keys(DB_FILES) as DbKey[];

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const DATA = join(ROOT, "data");

export function resolveDbDir(dir = process.env.DB_DIR ?? "./data/db"): string {
  return resolve(ROOT, dir);
}

const OPENFDA_LABEL_URL = "https://api.fda.gov/drug/label.json";
// Pinned: ~9 MB, 111 patients. The demo patients are added on top (data/hospital_record*.json).
const SYNTHEA_URLS = [
  "https://synthetichealth.github.io/synthea-sample-data/downloads/latest/synthea_sample_data_csv_latest.zip",
  "https://synthetichealth.github.io/synthea-sample-data/downloads/synthea_sample_data_csv_apr2020.zip",
];
const SYNTHEA_TABLES = ["patients", "encounters", "medications"] as const;
const MAX_TEXT = 2000;

/** DBs being built right now, for status(). */
export const seeding = new Set<DbKey>();

type Log = (msg: string) => void;

// ---------- helpers ----------

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') (field += '"'), i++;
        else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") row.push(field), (field = "");
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field), rows.push(row), (row = []), (field = "");
    } else field += c;
  }
  if (field || row.length) row.push(field), rows.push(row);
  return rows.filter((r) => r.length > 1 || r[0] !== "");
}

const q = (name: string) => `"${name.replace(/"/g, '""')}"`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function createMeta(db: DatabaseSync, meta: Record<string, string | number>) {
  db.exec("CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT)");
  const put = db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)");
  for (const [k, v] of Object.entries(meta)) put.run(k, String(v));
  put.run("seeded_at", new Date().toISOString());
}

/** True if the file exists and finished seeding (meta.seeded_at is set). */
export function isSeeded(file: string): boolean {
  if (!existsSync(file)) return false;
  try {
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      const row = db.prepare("SELECT value FROM meta WHERE key = 'seeded_at'").get() as { value?: string } | undefined;
      return Boolean(row?.value);
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

/** Write to <name>.db.tmp, then rename, so a crash never leaves a half-built DB that looks ready. */
async function build(dir: string, key: DbKey, fill: (db: DatabaseSync) => Promise<Record<string, string | number>>) {
  const file = join(dir, DB_FILES[key]);
  const tmp = file + ".tmp";
  rmSync(tmp, { force: true });
  const db = new DatabaseSync(tmp);
  try {
    const meta = await fill(db);
    createMeta(db, meta);
  } finally {
    db.close();
  }
  for (const ext of ["", "-wal", "-shm", "-journal"]) if (ext) rmSync(file + ext, { force: true });
  renameSync(tmp, file);
}

// ---------- medical_terms.db ----------

async function seedTerms(db: DatabaseSync, log: Log) {
  db.exec(`CREATE TABLE terms (
    term           TEXT PRIMARY KEY COLLATE NOCASE,
    category       TEXT,
    meaning        TEXT,
    plain_language TEXT
  )`);
  const [header, ...rows] = parseCsv(readFileSync(join(DATA, "medical_terms.csv"), "utf8"));
  const col = (name: string) => header.indexOf(name);
  const ins = db.prepare("INSERT OR IGNORE INTO terms (term, category, meaning, plain_language) VALUES (?, ?, ?, ?)");
  let n = 0;
  db.exec("BEGIN");
  for (const r of rows) {
    const term = r[col("term")]?.trim();
    if (!term) continue;
    n += Number(ins.run(term, r[col("category")] ?? "", r[col("meaning")] ?? "", r[col("plain_language")] ?? "").changes);
  }
  db.exec("COMMIT");
  log(`[terms] ${n} terms`);
  return { source: "data/medical_terms.csv", rows: n };
}

// ---------- drug_reference.db ----------

type Label = Record<string, any> & { openfda?: Record<string, string[]> };

function section(label: Label, ...keys: string[]): string {
  for (const k of keys) {
    const v = label[k];
    if (v && (!Array.isArray(v) || v.length)) {
      const text = (Array.isArray(v) ? v.join(" ") : String(v)).split(/\s+/).join(" ").trim();
      if (text) return text.slice(0, MAX_TEXT);
    }
  }
  return "";
}

/** Same ranking as day-one's download_datasets.py: the drug on its own, has a route, not a kit, oral, most sections. */
function labelScore(name: string, label: Label): number[] {
  const ofda = label.openfda ?? {};
  const want = name.trim().toLowerCase();
  const generics = (ofda.generic_name ?? []).map((g) => g.trim().toLowerCase());
  const match = generics.includes(want)
    ? 2
    : generics.some((g) => g.startsWith(want + " ") && !g.includes(",") && !g.includes(" and "))
      ? 1
      : 0;
  const routes = new Set((ofda.route ?? []).map((r) => r.trim().toUpperCase()));
  const isKit = (ofda.brand_name ?? []).some((b) => b.toLowerCase().split(/\s+/).includes("kit"));
  const sections = ["indications_and_usage", "purpose", "adverse_reactions", "warnings", "warnings_and_cautions", "boxed_warning"].filter(
    (k) => label[k],
  ).length;
  return [match, routes.size ? 1 : 0, isKit ? 0 : 1, routes.has("ORAL") ? 1 : 0, sections];
}

const cmp = (a: number[], b: number[]) => {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
};

// Spelling and brand variants openFDA doesn't always list for the label we pick.
const EXTRA_ALIASES: Record<string, string> = {
  lasix: "furosemide",
  coreg: "carvedilol",
  plavix: "clopidogrel",
  crestor: "rosuvastatin",
  nitrostat: "nitroglycerin",
  aleve: "naproxen",
  spiriva: "tiotropium",
  ventolin: "albuterol",
  proair: "albuterol",
  salbutamol: "albuterol",
  zithromax: "azithromycin",
  glucophage: "metformin",
  zestril: "lisinopril",
  prinivil: "lisinopril",
};

async function fetchLabels(name: string, apiKey: string | undefined, log: Log): Promise<Label[]> {
  const params = new URLSearchParams({ search: `openfda.generic_name:"${name}"`, limit: "25" });
  if (apiKey) params.set("api_key", apiKey);
  const url = `${OPENFDA_LABEL_URL}?${params}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(url, { headers: { "User-Agent": "halo-seed/1.0" }, signal: AbortSignal.timeout(60_000) });
    if (res.ok) return ((await res.json()) as { results?: Label[] }).results ?? [];
    if ((res.status >= 500 || res.status === 429) && attempt < 2) {
      await sleep(2000 * (attempt + 1));
      continue;
    }
    if (res.status !== 404) log(`  ! ${name}: HTTP ${res.status}`);
    return [];
  }
  return [];
}

async function seedDrugs(db: DatabaseSync, log: Log) {
  db.exec(`CREATE TABLE drugs (
    id             TEXT PRIMARY KEY,
    generic_name   TEXT NOT NULL UNIQUE,
    brand_names    TEXT,
    purpose        TEXT,
    side_effects   TEXT,
    warnings       TEXT,
    boxed_warning  TEXT,
    route          TEXT,
    openfda_set_id TEXT,
    plain_purpose  TEXT,
    fetched_at     TEXT
  );
  CREATE TABLE drug_aliases (
    alias        TEXT PRIMARY KEY,
    generic_name TEXT NOT NULL REFERENCES drugs(generic_name)
  );`);
  const names = [
    ...new Set(
      readFileSync(join(DATA, "common_drugs.txt"), "utf8")
        .split("\n")
        .map((l) => l.trim().toLowerCase())
        .filter((l) => l && !l.startsWith("#")),
    ),
  ];
  const apiKey = process.env.OPENFDA_API_KEY || undefined;
  const insDrug = db.prepare(`INSERT INTO drugs (id, generic_name, brand_names, purpose, side_effects, warnings, boxed_warning, route, openfda_set_id, fetched_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  const insAlias = db.prepare("INSERT OR IGNORE INTO drug_aliases (alias, generic_name) VALUES (?, ?)");
  const missing: string[] = [];
  log(`[drugs] looking up ${names.length} drugs in openFDA${apiKey ? " (with API key)" : ""} ...`);
  for (const [i, name] of names.entries()) {
    const results = await fetchLabels(name, apiKey, log);
    if (results.length) {
      const best = results.reduce((a, b) => (cmp(labelScore(name, b), labelScore(name, a)) > 0 ? b : a));
      const ofda = best.openfda ?? {};
      const brands = [...new Set(ofda.brand_name ?? [])].sort();
      insDrug.run(
        "drug:" + name.replace(/ /g, "_"),
        name,
        brands.join("; "),
        section(best, "indications_and_usage", "purpose"),
        section(best, "adverse_reactions"),
        section(best, "warnings_and_cautions", "warnings", "warnings_and_precautions"),
        section(best, "boxed_warning"),
        (ofda.route ?? []).join("; "),
        best.set_id ?? "",
        new Date().toISOString(),
      );
      for (const b of brands) {
        const alias = b.trim().toLowerCase();
        if (alias && alias !== name) insAlias.run(alias, name);
      }
    } else missing.push(name);
    if ((i + 1) % 25 === 0) log(`  ${i + 1}/${names.length}`);
    await sleep(apiKey ? 50 : 300); // stay under 240 requests/minute without a key
  }
  const have = new Set((db.prepare("SELECT generic_name FROM drugs").all() as { generic_name: string }[]).map((r) => r.generic_name));
  for (const [alias, generic] of Object.entries(EXTRA_ALIASES)) if (have.has(generic)) insAlias.run(alias, generic);
  const rows = have.size;
  if (!rows) throw new Error("openFDA returned no labels; not marking drug_reference ready");
  log(`[drugs] ${rows} drugs` + (missing.length ? `; no openFDA label for ${missing.length}: ${missing.join(", ")}` : ""));
  return { source: "openFDA drug labels (api.fda.gov/drug/label.json)", rows, missing: missing.join(", ") };
}

// ---------- hospital_records.db ----------

async function downloadSynthea(log: Log): Promise<Uint8Array> {
  for (const url of SYNTHEA_URLS) {
    log(`[hospital] downloading ${url} ...`);
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(600_000) });
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
      log(`  ! HTTP ${res.status}`);
    } catch (e) {
      log(`  ! ${(e as Error).message}`);
    }
  }
  throw new Error("could not download the Synthea sample data");
}

type DemoRecord = { patient: { name: string; dob: string; mrn: string }; asOf: string; meds: { generic: string; dose?: string; freq?: string }[] };

function demoRecords(): DemoRecord[] {
  return readdirSync(DATA)
    .filter((f) => /^hospital_record.*\.json$/.test(f))
    .map((f) => JSON.parse(readFileSync(join(DATA, f), "utf8")) as DemoRecord);
}

function insertRow(db: DatabaseSync, table: string, cols: string[], row: Record<string, string>) {
  const use = cols.filter((c) => c in row);
  db.prepare(`INSERT OR REPLACE INTO ${q(table)} (${use.map(q).join(", ")}) VALUES (${use.map(() => "?").join(", ")})`).run(
    ...use.map((c) => row[c]),
  );
}

async function seedHospital(db: DatabaseSync, log: Log) {
  const zip = await downloadSynthea(log);
  const files = unzipSync(zip, {
    filter: (f) => SYNTHEA_TABLES.some((t) => f.name.toLowerCase().endsWith(`/${t}.csv`) || f.name.toLowerCase() === `${t}.csv`),
  });
  const meta: Record<string, string | number> = { source: "Synthea sample data (synthetic, Apache 2.0)", url: SYNTHEA_URLS[0] };
  const columns: Record<string, string[]> = {};
  for (const table of SYNTHEA_TABLES) {
    const entry = Object.entries(files).find(([n]) => n.toLowerCase().split("/").pop() === `${table}.csv`);
    if (!entry) throw new Error(`${table}.csv not found in the Synthea zip`);
    const [header, ...rows] = parseCsv(strFromU8(entry[1]));
    // Every Synthea column as TEXT, straight from the header. SIG is ours: the demo rows' frequency.
    const cols = table === "medications" && !header.includes("SIG") ? [...header, "SIG"] : header;
    columns[table] = cols;
    const pk = table !== "medications" && cols.includes("Id");
    db.exec(`CREATE TABLE ${q(table)} (${cols.map((c) => `${q(c)} TEXT${pk && c === "Id" ? " PRIMARY KEY" : ""}`).join(", ")})`);
    const ins = db.prepare(`INSERT OR IGNORE INTO ${q(table)} (${header.map(q).join(", ")}) VALUES (${header.map(() => "?").join(", ")})`);
    db.exec("BEGIN");
    for (const r of rows) ins.run(...header.map((_, i) => r[i] ?? ""));
    db.exec("COMMIT");
    meta[`rows_${table}`] = rows.length;
    log(`[hospital] ${table}: ${rows.length} rows`);
  }
  db.exec(`CREATE INDEX patients_dob ON patients(BIRTHDATE);
           CREATE INDEX meds_patient ON medications(PATIENT, START);`);

  // Demo patients: the sample sheets' patients aren't in Synthea, so add them (with carvedilol 25 mg for the conflict demo).
  const added: string[] = [];
  for (const d of demoRecords()) {
    const [first, ...rest] = d.patient.name.trim().split(/\s+/);
    const last = rest.join(" ");
    const hit = (db.prepare("SELECT Id, LAST FROM patients WHERE BIRTHDATE = ?").all(d.patient.dob) as { Id: string; LAST: string }[]).find(
      (p) => p.LAST.replace(/\d+$/, "").toLowerCase() === last.toLowerCase(),
    );
    if (hit) continue;
    insertRow(db, "patients", columns.patients, { Id: d.patient.mrn, BIRTHDATE: d.patient.dob, DEATHDATE: "", FIRST: first, LAST: last });
    db.prepare("DELETE FROM medications WHERE PATIENT = ?").run(d.patient.mrn);
    for (const m of d.meds)
      insertRow(db, "medications", columns.medications, {
        START: d.asOf,
        STOP: "",
        PATIENT: d.patient.mrn,
        ENCOUNTER: "",
        CODE: "",
        DESCRIPTION: `${m.generic} ${(m.dose ?? "").toUpperCase()}`.trim(),
        SIG: m.freq ?? "",
      });
    added.push(`${d.patient.name} (${d.patient.mrn}, ${d.meds.length} meds)`);
  }
  if (added.length) log(`[hospital] added demo patients: ${added.join("; ")}`);
  meta.demo_patients = added.join("; ");
  meta.rows = Number(meta.rows_patients);
  return meta;
}

// ---------- entry ----------

const FILL: Record<DbKey, (db: DatabaseSync, log: Log) => Promise<Record<string, string | number>>> = {
  terms: seedTerms,
  hospital: seedHospital,
  drugs: seedDrugs,
};

/** Build each DB that isn't seeded yet (or all of `only`, with force). Fast ones first; drugs takes minutes. */
export async function seedMissing(opts: { dir?: string; only?: DbKey[]; force?: boolean; log?: Log } = {}) {
  const dir = resolveDbDir(opts.dir);
  const log = opts.log ?? ((m: string) => console.log(m));
  mkdirSync(dir, { recursive: true });
  const order: DbKey[] = ["terms", "hospital", "drugs"];
  const results: Partial<Record<DbKey, "seeded" | "skipped" | string>> = {};
  for (const key of order) {
    if (opts.only && !opts.only.includes(key)) continue;
    const file = join(dir, DB_FILES[key]);
    if (!opts.force && isSeeded(file)) {
      results[key] = "skipped";
      continue;
    }
    seeding.add(key);
    const t0 = Date.now();
    try {
      await build(dir, key, (db) => FILL[key](db, log));
      log(`[${key}] ready: ${file} (${(statSync(file).size / 1e6).toFixed(1)} MB, ${((Date.now() - t0) / 1000).toFixed(0)} s)`);
      results[key] = "seeded";
    } catch (e) {
      log(`[${key}] FAILED: ${(e as Error).message}`);
      results[key] = `failed: ${(e as Error).message}`;
    } finally {
      seeding.delete(key);
    }
  }
  return results;
}

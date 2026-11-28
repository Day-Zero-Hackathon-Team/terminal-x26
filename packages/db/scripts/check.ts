// npm run db:check: prints row counts and runs the demo lookups against DB_DIR. Exits 1 if anything is missing.

import * as db from "../src/index.js";

db.openDbs();
const s = db.status();
console.log("status", s);
let ok = db.DB_KEYS.every((k) => s[k].ready && s[k].rows > 0);

const want = (label: string, pass: boolean, detail: unknown) => {
  console.log(`${pass ? "OK  " : "FAIL"} ${label}`, detail);
  ok &&= pass;
};

const demoDrugs = ["furosemide", "carvedilol", "lisinopril", "clopidogrel", "rosuvastatin", "nitroglycerin", "naproxen", "prednisone", "azithromycin", "tiotropium", "albuterol", "metformin", "theophylline"];
const drugs = db.lookupDrugs(demoDrugs);
want("drugs: all 13 demo medicines", drugs.length === demoDrugs.length, drugs.map((d) => d.generic_name).join(", "));
const brands = { Lasix: "furosemide", Coreg: "carvedilol", Spiriva: "tiotropium", ProAir: "albuterol" };
const resolved = Object.entries(brands).map(([b, g]) => [b, db.aliasToGeneric(b), g]);
want("drugs: brand names → generic", resolved.every(([, got, g]) => got === g), resolved.map(([b, got]) => `${b} → ${got}`).join(", "));
const terms = db.lookupTerms(["BID", "qHS", "PRN", "nebs", "d/c", "HFrEF"]);
want("terms: demo jargon resolves", terms.length === 6, terms.map((t) => `${t.term} → ${t.plain_language}`));

const ellis = db.findPatient({ dob: "03/14/1951", first: "Margaret", last: "Ellis" });
const meds = ellis ? db.activeMeds(ellis.Id, "2026-11-20") : [];
const carv = meds.find((m) => m.generic === "carvedilol");
want("hospital: Margaret Ellis + carvedilol 25 mg", carv?.dose === "25 mg", { patient: ellis?.Id, meds: meds.map((m) => `${m.generic} ${m.dose ?? ""} ${m.freq ?? ""}`.trim()) });
const brenner = db.findPatient({ dob: "1948-07-02", last: "Brenner" });
want("hospital: Harold Brenner", Boolean(brenner), brenner?.Id);
want("parseSyntheaMed", db.parseSyntheaMed("24 HR Metformin hydrochloride 500 MG Extended Release Oral Tablet").dose === "500 mg", db.parseSyntheaMed("24 HR Metformin hydrochloride 500 MG Extended Release Oral Tablet"));

process.exit(ok ? 0 : 1);

// Live check of the Extract step on a sample sheet: `npm run try:extract -w apps/server [-- heart-failure]`
import "dotenv/config";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ROOT } from "./store.js";
import { numberLines } from "./lines.js";
import { extract } from "./pipeline/extract.js";

const id = process.argv[2] ?? "heart-failure";
const lines = numberLines(readFileSync(resolve(ROOT, "data/samples", `${id}.txt`), "utf8"));
console.log(`${lines.length} lines; calling Extract...`);

const r = await extract(lines, (kind, text) => console.log(`  [${kind}] ${text}`));
const d = r.data;
console.log(`\nExtract took ${r.ms} ms`);
console.log(`patient: ${d.patient.name} (${d.patient.dob ?? "no dob"}), ${d.admitted} -> ${d.discharged}`);
console.log(`meds (${d.meds.length}):`);
for (const m of d.meds) console.log(`  ${m.status.padEnd(9)} ${m.generic} ${m.dose} ${m.route ?? ""} ${m.freq}  [${m.sources.join(",")}]${m.note ? `  note: ${m.note}` : ""}`);
console.log(`diagnoses ${d.diagnoses.length}, course ${d.course.length}, homeCare ${d.homeCare.length}, followUps ${d.followUps.length}`);
console.log(`warnings (${d.warnings.length}): ${d.warnings.map((w) => `${w.action}@${w.sources.join(",")}`).join("  ")}`);
console.log(`terms: ${d.terms.join(", ")}`);
console.log(`issues: ${r.issues.length ? r.issues.map((i) => `${i.kind}: ${i.detail}`).join(" | ") : "none"}`);

// Expected for the heart-failure sample.
if (id === "heart-failure") {
  const fails: string[] = [];
  const med = (g: string) => d.meds.find((m) => m.generic === g);
  if (d.meds.length !== 7) fails.push(`expected 7 meds, got ${d.meds.length}`);
  if (med("carvedilol")?.dose !== "12.5 mg") fails.push(`carvedilol dose ${med("carvedilol")?.dose}`);
  if (med("furosemide")?.status !== "new") fails.push("furosemide not new");
  if (med("naproxen")?.status !== "stopped") fails.push("naproxen not stopped");
  if (med("lisinopril")?.status !== "changed") fails.push("lisinopril not changed");
  if (d.warnings.filter((w) => w.action === "call_911").length !== 4) fails.push("expected 4 call_911 warnings");
  if (d.warnings.filter((w) => w.action === "call_doctor").length !== 3) fails.push("expected 3 call_doctor warnings");
  console.log(fails.length ? `\nFAIL: ${fails.join("; ")}` : "\nPASS: matches the heart-failure sheet");
  process.exitCode = fails.length ? 1 : 0;
}

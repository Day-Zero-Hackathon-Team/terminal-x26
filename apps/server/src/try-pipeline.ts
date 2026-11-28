// Live run of the whole pipeline on a sample: `npm run try:pipeline -w apps/server [-- copd]`
import "dotenv/config";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { DischargeRecord } from "@halo/shared";
import { ROOT } from "./store.js";
import { jobs, startJob } from "./pipeline/run.js";

const id = process.argv[2] ?? "heart-failure";
const text = readFileSync(resolve(ROOT, "data/samples", `${id}.txt`), "utf8");
const t0 = Date.now();
const rec = await new Promise<DischargeRecord | null>((done) => {
  const jobId = startJob({ sampleText: text, sampleId: id }, "demo", (r) => done(r));
  let shown = 0;
  const tick = setInterval(() => {
    const j = jobs.get(jobId)!;
    for (const m of j.messages.slice(shown)) console.log(`  ${((m.at - t0) / 1000).toFixed(1).padStart(5)}s [${m.kind}] ${m.from} -> ${m.to}: ${m.text}`);
    shown = j.messages.length;
    if (j.status !== "running") {
      clearInterval(tick);
      if (j.status !== "done") done(null);
    }
  }, 200);
});
const secs = (Date.now() - t0) / 1000;
if (!rec) {
  console.log(`\nFAILED after ${secs.toFixed(1)} s`);
  process.exit(1);
}

console.log(`\n${rec.patient.name}, record ${rec.patient.matchedRecordId ?? "none"}; ${secs.toFixed(1)} s`);
for (const s of rec.sections) {
  console.log(`\n## ${s.title}`);
  for (const b of s.bullets) console.log(`  - ${b.text}  [${b.sources.join(",")}]`);
}
for (const f of rec.fallbacks) console.log(`\n## ${f.title}: FALLBACK (${f.original.length} original lines)`);
console.log(`\n## Warnings`);
for (const w of rec.warnings) console.log(`  - [${w.action}] ${w.text}  [${w.sources.join(",")}]`);
console.log(`\n## Meds`);
for (const m of rec.meds)
  console.log(`  ${m.generic} ${m.dose} ${m.status}/${m.recordStatus ?? "-"} times=${m.times.join("+") || "-"}${m.conflict ? ` CONFLICT ${m.conflict.paper} vs ${m.conflict.record}` : ""} | ${m.plain}`);
console.log(`record-only: ${rec.recordOnlyMeds.map((m) => `${m.generic} ${m.dose}`).join(", ") || "none"}`);
console.log(`questions: ${rec.questionsForDoctor.join(" | ")}`);
console.log(`check: pass=${rec.check.pass} grade=${rec.check.readingGrade} retries=${rec.check.retries} issues=${rec.check.issues.length}`);
for (const i of rec.check.issues) console.log(`  issue ${i.bullet} ${i.type}: ${i.fix ?? ""}`);

const fails: string[] = [];
const med = (g: string) => rec.meds.find((m) => m.generic === g);
if (secs > 60) fails.push(`took ${secs.toFixed(1)} s (> 60)`);
const paperWarnings = rec.lines.filter((l) => l.page === 2 && l.n > 0).length; // sanity only
void paperWarnings;
if (id === "heart-failure") {
  if (!rec.patient.matchedRecordId) fails.push("no hospital record match");
  if (med("carvedilol")?.conflict?.record !== "25 mg") fails.push("carvedilol conflict missing");
  if (rec.warnings.filter((w) => w.action === "call_911").length !== 4) fails.push("expected 4 call_911 warnings");
  if (med("lisinopril")?.conflict) fails.push("lisinopril should not be a conflict (papers say changed)");
}
if (id === "copd") {
  if (!rec.recordOnlyMeds.some((m) => m.generic === "lisinopril")) fails.push("lisinopril should be record-only");
  if (med("tiotropium")?.conflict) fails.push("tiotropium should not be a conflict (papers say changed)");
  if (rec.warnings.filter((w) => w.action === "call_911").length !== 3) fails.push("expected 3 call_911 warnings");
}
console.log(fails.length ? `\nFAIL: ${fails.join("; ")}` : `\nPASS`);
process.exit(fails.length ? 1 : 0);

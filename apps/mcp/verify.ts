// bun verify.ts  - hand-written stand-in for the SDK scaffold's verify.ts.
// Spawns server.ts over real MCP stdio (fixture data) and checks, per
// docs.voiceos.com/integrations/testing plus our own BUILD_PLAN rules:
//  - registered tools == manifest tools, both ways, with matching arg names
//  - every tool has a "Use when the user asks..." description
//  - only acting tools (log_dose) declare a confirmation; its {{binds}} exist in inputSchema
//  - every process.env.X read in the code is declared as a preference
//  - each fixture call returns JSON text with 1-3 glance blocks that pass the documented caps
//  - safety strings: conflict wording, 911 lead, care-team fallback
// If @voiceos/integration-sdk is installed, also runs its validateManifest.

import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { validateBlock } from "./src/glance.ts";

const dir = import.meta.dir;
const manifest = JSON.parse(readFileSync(join(dir, "voiceos.integration.json"), "utf8"));
const preview = JSON.parse(readFileSync(join(dir, "voiceos.integration.preview.json"), "utf8"));
const ACTING = new Set(["log_dose"]);

const failures: string[] = [];
const ok = (cond: unknown, msg: string) => {
  if (!cond) failures.push(msg);
  console.error(`${cond ? "  ✓" : "  ✗"} ${msg}`);
};

console.error("Manifest");
ok(manifest.schemaVersion === 1 && preview.schemaVersion === 1, "manifest and preview are schemaVersion 1");
ok(Array.isArray(manifest.permissions), "permissions is an array");
ok((manifest.asr?.vocabulary?.length ?? 0) <= 10, "asr.vocabulary has <= 10 terms (host honours ~10)");
ok(manifest.summary.length <= 140, "summary <= 140 chars");

try {
  const sdkName = "@voiceos/integration-sdk"; // optional; not a declared dependency
  const sdk: any = await import(sdkName);
  const res = sdk.validateManifest?.(manifest);
  if (res) ok(res.ok, `SDK validateManifest${res.ok ? "" : ": " + res.errors.join("; ")}`);
} catch {
  console.error("  - @voiceos/integration-sdk not installed; skipped SDK validateManifest");
}

// Env vars read by code must be declared, or they arrive empty.
const declared = new Set((manifest.preferences ?? []).map((p: any) => p.name));
const srcFiles = ["server.ts", ...readdirSync(join(dir, "src")).map((f) => join("src", f))];
const envReads = new Set<string>();
for (const f of srcFiles) for (const m of readFileSync(join(dir, f), "utf8").matchAll(/env\.([A-Z][A-Z0-9_]+)/g)) envReads.add(m[1]);
for (const v of envReads) ok(declared.has(v), `env ${v} is declared as a preference`);

for (const t of manifest.tools) {
  const conf = !!t.confirmation;
  ok(conf === ACTING.has(t.name), `${t.name}: confirmation ${ACTING.has(t.name) ? "declared (acting)" : "absent (read-only)"}`);
  if (conf) {
    const binds = [...JSON.stringify(t.confirmation).matchAll(/\{\{([a-zA-Z0-9_.]+)\}\}/g)].map((m) => m[1].split(".")[0]);
    for (const b of binds) ok(b in (t.inputSchema.properties ?? {}), `${t.name}: confirmation bind {{${b}}} is in inputSchema`);
  }
}

console.error("\nMCP handshake (fixture data)");
const transport = new StdioClientTransport({
  command: "bun",
  args: [join(dir, "server.ts")],
  env: { ...(process.env as Record<string, string>), DAYONE_DATA_SOURCE: "fixture" },
  stderr: "ignore",
});
const client = new Client({ name: "dayone-verify", version: "0.0.0" });
await client.connect(transport);

const { tools } = await client.listTools();
const live = new Map(tools.map((t) => [t.name, t]));
const declaredTools = new Map<string, any>(manifest.tools.map((t: any) => [t.name, t]));
for (const name of declaredTools.keys()) ok(live.has(name), `manifest tool ${name} is registered`);
for (const name of live.keys()) ok(declaredTools.has(name), `registered tool ${name} is in the manifest`);
for (const [name, t] of live) {
  const m = declaredTools.get(name);
  if (!m) continue;
  ok(/^Use when the user/.test(t.description ?? "") && t.description === m.description, `${name}: description starts "Use when the user" and matches manifest`);
  const a = Object.keys((t.inputSchema as any).properties ?? {}).sort().join(",");
  const b = Object.keys(m.inputSchema.properties ?? {}).sort().join(",");
  ok(a === b, `${name}: args match manifest (${a || "none"})`);
  const ra = ((t.inputSchema as any).required ?? []).sort().join(",");
  const rb = (m.inputSchema.required ?? []).sort().join(",");
  ok(ra === rb, `${name}: required args match manifest (${ra || "none"})`);
}

console.error("\nFixture calls");
const results: Record<string, any> = {};
for (const [name, fx] of Object.entries<any>(preview.tools)) {
  const t0 = Date.now();
  const res: any = await client.callTool({ name, arguments: fx.args });
  const text = res.content?.find((c: any) => c.type === "text")?.text;
  if (res.isError || !text) {
    ok(false, `${name}: returned text (got ${res.isError ? "error: " + text : "nothing"})`);
    continue;
  }
  const json = JSON.parse(text);
  results[name] = json;
  const blocks = json._voiceos_glance?.blocks ?? [];
  ok(blocks.length >= 1 && blocks.length <= 3, `${name}: ${blocks.length} glance blocks (1-3) in ${Date.now() - t0} ms`);
  if (fx.expectedGlanceBlocks !== undefined) ok(blocks.length === fx.expectedGlanceBlocks, `${name}: expected ${fx.expectedGlanceBlocks} blocks`);
  for (const b of blocks) {
    const errs = validateBlock(b);
    ok(errs.length === 0, `${name}: ${b.type} block within caps${errs.length ? " - " + errs.join("; ") : ""}`);
  }
  ok(typeof json.say === "string" && json.say.length > 0, `${name}: has a spoken 'say' fact`);
}

console.error("\nSafety wording");
const call = async (name: string, args: any) => {
  const r: any = await client.callTool({ name, arguments: args });
  return r.isError ? { error: r.content?.[0]?.text } : JSON.parse(r.content[0].text);
};
ok(/papers say 12\.5 mg but your hospital record says 25 mg\. Please check with your care team/.test(results.explain_medication?.say ?? ""), "carvedilol conflict is flagged, not resolved");
ok(/^Your papers say to call 911 if/.test(results.check_symptom?.say ?? ""), "weight gain leads with 'Your papers say to call 911 if'");
const nomatch = await call("check_symptom", { symptom: "my toe itches" });
ok(/^Your papers don't list that/.test(nomatch.say ?? ""), "unlisted symptom -> 'Your papers don't list that...'");
const unknown = await call("ask_discharge_papers", { question: "Is bourbon OK?" });
ok(unknown.say === "Your papers don't say. Please ask your care team." && unknown.answered === false, "uncovered question -> care team fallback");
const stopped = await call("log_dose", { medication: "naproxen" });
ok(!!stopped.error && /stopped/.test(stopped.error), "logging a stopped medicine is refused");
const fuzzy = await call("explain_medication", { name: "Lasix" });
ok(fuzzy.generic === "furosemide", "brand name Lasix resolves to furosemide");

await client.close();
console.error(failures.length ? `\n${failures.length} check(s) failed` : "\nAll checks passed");
process.exit(failures.length ? 1 : 0);

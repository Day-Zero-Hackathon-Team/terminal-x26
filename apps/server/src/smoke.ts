// Quick live check of the Nemotron key and models: `npm run smoke -w apps/server`
import "dotenv/config";
import { chatJson, MODELS } from "./llm.js";

const system =
  'Answer only from the given discharge lines. Reply as JSON: {"answered": boolean, "answer": string, "sources": string[]}. Cite line ids.';
const user = `Lines:
p1:L14 NEW: Furosemide (Lasix) 40 mg PO BID
p1:L16 CONTINUED: Carvedilol 12.5 mg PO BID with food

Question: How often do I take furosemide?`;

for (const [role, model] of Object.entries(MODELS)) {
  const t0 = Date.now();
  try {
    const out = await chatJson({ model, system, user, timeoutMs: 60000 });
    console.log(`${role} ${model}: ${Date.now() - t0} ms ->`, JSON.stringify(out));
  } catch (e) {
    console.log(`${role} ${model}: FAILED after ${Date.now() - t0} ms -> ${(e as Error).message}`);
  }
}

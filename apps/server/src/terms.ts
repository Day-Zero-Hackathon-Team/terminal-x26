// GET /api/terms/:term. Until packages/db (medical_terms.db) lands, terms come from the current
// record's `lookups` (term:X entries, text "meaning: plain words").
// TODO(dilan): swap for lookupTerms() from packages/db once Yusuf pushes it.

import type { DischargeRecord, TermResult } from "@halo/shared";

export function lookupTerm(r: DischargeRecord | null, raw: string): TermResult | null {
  const q = raw.trim().toLowerCase().replace(/s$/, "");
  if (!q || !r) return null;
  for (const [id, l] of Object.entries(r.lookups ?? {})) {
    if (l.kind !== "term") continue;
    const term = id.slice("term:".length);
    if (term.toLowerCase().replace(/s$/, "") !== q) continue;
    const i = l.text.indexOf(":");
    const meaning = i > 0 ? l.text.slice(0, i).trim() : l.text;
    const plain = i > 0 ? l.text.slice(i + 1).trim() : l.text;
    return { term, meaning, plain };
  }
  return null;
}

// VoiceOS glance blocks (docs.voiceos.com/integrations/reference/glance-blocks).
// Over-cap or off-schema blocks are DROPPED silently by the host, so every builder
// here pre-trims to the documented caps, and `validateBlock` is used by verify.ts.

export type Tone = "neutral" | "good" | "bad";

export const ICONS = [
  "calendar", "clock", "timer", "bed", "car", "mail", "message", "music", "sun", "moon",
  "cloud", "rain", "star", "folder", "file", "globe", "pin", "phone", "person", "heart",
  "bolt", "check", "x", "mic", "note", "list", "battery", "chart", "dollar", "home",
  "wifi", "coffee", "plane", "sparkle",
] as const;
export type Icon = (typeof ICONS)[number];

export type Badge = { text: string; tone?: Tone };
export type ListRow = { title: string; subtitle?: string; trailing?: string; icon?: Icon; badge?: Badge };

export type Block =
  | { type: "header"; title: string; trailing?: string; icon?: Icon }
  | { type: "list"; header?: string; rows: ListRow[] }
  | { type: "badges"; items: Badge[] }
  | { type: "countdown"; until: string; label?: string }
  | { type: "progress"; style?: "bar" | "ring"; value: number; max?: number; label?: string; icon?: Icon; tone?: Tone }
  | { type: "stats"; items: { label: string; value: string; delta?: string; tone?: Tone }[] }
  | { type: "keyValue"; pairs: [string, string][] };

/** Trim to `max` chars, ending in an ellipsis when cut. Empty stays empty. */
export function cap(s: string | undefined, max: number): string {
  const t = (s ?? "").replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max - 1).trimEnd() + "…";
}

export const header = (title: string, opts: { trailing?: string; icon?: Icon } = {}): Block => ({
  type: "header",
  title: cap(title, 60),
  ...(opts.trailing ? { trailing: cap(opts.trailing, 40) } : {}),
  ...(opts.icon ? { icon: opts.icon } : {}),
});

export const badge = (text: string, tone?: Tone): Badge => ({ text: cap(text, 24), ...(tone ? { tone } : {}) });

export const list = (rows: ListRow[], headerText?: string): Block => ({
  type: "list",
  ...(headerText ? { header: cap(headerText, 60) } : {}),
  rows: rows.slice(0, 6).map((r) => ({
    title: cap(r.title, 60),
    ...(r.subtitle ? { subtitle: cap(r.subtitle, 72) } : {}),
    ...(r.trailing && !r.badge ? { trailing: cap(r.trailing, 24) } : {}),
    ...(r.icon ? { icon: r.icon } : {}),
    ...(r.badge ? { badge: badge(r.badge.text, r.badge.tone) } : {}),
  })),
});

export const badges = (items: Badge[]): Block => ({
  type: "badges",
  items: items.slice(0, 3).map((b) => badge(b.text, b.tone)),
});

export const countdown = (until: string, label?: string): Block => ({
  type: "countdown",
  until,
  ...(label ? { label: cap(label, 60) } : {}),
});

export const progressRing = (value: number, max: number, label?: string, tone?: Tone): Block => ({
  type: "progress",
  style: "ring",
  value: Math.max(0, value),
  max: Math.max(1, max), // default is 100 and must be > 0; never send 1-as-100%
  ...(label ? { label: cap(label, 60) } : {}),
  ...(tone ? { tone } : {}),
});

export const stats = (items: { label: string; value: string; tone?: Tone }[]): Block => ({
  type: "stats",
  items: items.slice(0, 3).map((i) => ({
    label: cap(i.label, 48),
    value: cap(i.value, 20),
    ...(i.tone ? { tone: i.tone } : {}),
  })),
});

export const keyValue = (pairs: [string, string | undefined][]): Block => ({
  type: "keyValue",
  pairs: pairs
    .filter((p): p is [string, string] => !!p[1] && p[1].trim() !== "")
    .slice(0, 5)
    .map(([k, v]) => [cap(k, 32), cap(v, 64)]),
});

/** Spread into the tool's JSON result. The model never sees this part. */
export function glanceResult(blocks: Block[]): { _voiceos_glance: { blocks: Block[] } } {
  const kept = blocks.filter((b) => validateBlock(b).length === 0);
  if (kept.length < 1 || kept.length > 3) {
    throw new Error(`glance needs 1-3 valid blocks, got ${kept.length} of ${blocks.length}`);
  }
  return { _voiceos_glance: { blocks: kept } };
}

// ---- validation (mirrors the documented caps; used by glanceResult and verify.ts) ----

const len = (s: unknown, min: number, max: number) =>
  typeof s === "string" && s.length >= min && s.length <= max;
const optLen = (s: unknown, min: number, max: number) => s === undefined || len(s, min, max);
const okIcon = (i: unknown) => i === undefined || (ICONS as readonly string[]).includes(i as string);
const okTone = (t: unknown) => t === undefined || t === "neutral" || t === "good" || t === "bad";
const okBadge = (b: any) => b === undefined || (len(b.text, 1, 24) && okTone(b.tone));

export function validateBlock(b: any): string[] {
  const e: string[] = [];
  const need = (ok: boolean, msg: string) => { if (!ok) e.push(`${b?.type}: ${msg}`); };
  switch (b?.type) {
    case "header":
      need(len(b.title, 1, 60), "title 1-60");
      need(optLen(b.trailing, 1, 40), "trailing 1-40");
      need(okIcon(b.icon), `icon "${b.icon}" not in allowlist`);
      break;
    case "list":
      need(optLen(b.header, 1, 60), "header 1-60");
      need(Array.isArray(b.rows) && b.rows.length >= 1 && b.rows.length <= 6, "rows 1-6");
      for (const r of b.rows ?? []) {
        need(len(r.title, 1, 60), `row title 1-60 ("${r.title}")`);
        need(optLen(r.subtitle, 1, 72), "row subtitle 1-72");
        need(optLen(r.trailing, 1, 24), "row trailing 1-24");
        need(okIcon(r.icon), "row icon not in allowlist");
        need(okBadge(r.badge), "row badge text 1-24 / tone");
      }
      break;
    case "badges":
      need(Array.isArray(b.items) && b.items.length >= 1 && b.items.length <= 3, "items 1-3");
      for (const i of b.items ?? []) need(okBadge(i), `badge "${i?.text}" 1-24 / tone`);
      break;
    case "countdown":
      need(typeof b.until === "string" && !Number.isNaN(Date.parse(b.until)), "until must be ISO-8601");
      need(optLen(b.label, 1, 60), "label 1-60");
      break;
    case "progress":
      need(typeof b.value === "number" && b.value >= 0, "value >= 0");
      need(b.max === undefined || (typeof b.max === "number" && b.max > 0), "max > 0");
      need(b.style === undefined || b.style === "bar" || b.style === "ring", "style bar|ring");
      need(optLen(b.label, 1, 60), "label 1-60");
      need(okIcon(b.icon) && okTone(b.tone), "icon/tone");
      break;
    case "stats":
      need(Array.isArray(b.items) && b.items.length >= 1 && b.items.length <= 3, "items 1-3");
      for (const i of b.items ?? []) {
        need(len(i.label, 1, 48), "label 1-48");
        need(len(i.value, 1, 20), `value 1-20 ("${i.value}")`);
        need(okTone(i.tone), "tone");
      }
      break;
    case "keyValue":
      need(Array.isArray(b.pairs) && b.pairs.length >= 1 && b.pairs.length <= 5, "pairs 1-5");
      for (const p of b.pairs ?? []) need(len(p?.[0], 1, 32) && len(p?.[1], 1, 64), `pair ${JSON.stringify(p)} label 1-32 value 1-64`);
      break;
    default:
      e.push(`unknown block type "${b?.type}"`);
  }
  return e;
}

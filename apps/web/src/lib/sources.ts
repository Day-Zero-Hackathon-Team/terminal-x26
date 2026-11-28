import type { Line, SourceId } from "../types";

/** "p1:L22-26" / "p1:L22–26" → ["p1:L22", ..., "p1:L26"]. Other ids pass through. */
export function expandSource(id: SourceId): SourceId[] {
  const m = /^p(\d+):L(\d+)[-–](\d+)$/.exec(id);
  if (!m) return [id];
  const [, page, a, b] = m;
  const out: SourceId[] = [];
  for (let n = Number(a); n <= Number(b); n++) out.push(`p${page}:L${n}`);
  return out;
}

export function expandAll(ids: SourceId[]): Set<SourceId> {
  return new Set(ids.flatMap(expandSource));
}

export function isLine(id: SourceId) {
  return /^p\d+:L\d+/.test(id);
}

/** Human label for a source chip. */
export function sourceLabel(id: SourceId): string {
  const range = /^p(\d+):L(\d+)[-–](\d+)$/.exec(id);
  if (range) return `Page ${range[1]} · lines ${range[2]}–${range[3]}`;
  const line = /^p(\d+):L(\d+)$/.exec(id);
  if (line) return `Page ${line[1]} · line ${line[2]}`;
  const [kind, rest] = id.split(":");
  if (kind === "drug") return `Drug label · ${rest}`;
  if (kind === "term") return `Glossary · ${rest}`;
  if (kind === "record") return `Hospital record · ${rest}`;
  return id;
}

export function linesFor(ids: SourceId[], lines: Line[]): Line[] {
  const want = expandAll(ids);
  return lines.filter((l) => want.has(l.id));
}

export function overlaps(a: SourceId[], b: Set<SourceId>) {
  return a.some((id) => expandSource(id).some((x) => b.has(x)));
}

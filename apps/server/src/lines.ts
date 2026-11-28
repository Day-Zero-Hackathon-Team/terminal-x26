import type { Line } from "@dayone/shared";

/**
 * Split raw discharge text into numbered lines with `pN:LX` ids.
 * Pages break on `--- page N ---` or a form feed. Blank lines are skipped,
 * so L numbers count non-empty lines on that page.
 */
export function numberLines(text: string): Line[] {
  const pages = text.replace(/\r\n?/g, "\n").split(/^--- page \d+ ---\s*$|\f/m);
  const out: Line[] = [];
  pages.forEach((pageText, i) => {
    const page = i + 1;
    let n = 0;
    for (const raw of pageText.split("\n")) {
      const text = raw.trim();
      if (!text) continue;
      n += 1;
      out.push({ id: `p${page}:L${n}`, page, n, text });
    }
  });
  return out;
}

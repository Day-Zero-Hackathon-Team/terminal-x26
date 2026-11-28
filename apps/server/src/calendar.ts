// Follow-up visits as calendar events (.ics, RFC 5545), importable into Google, Apple and Outlook.
//
// The papers rarely give a time, so every event is all-day. Dates come from:
//   - an exact date on the papers (`dueDate`)                       -> that day
//   - "in 7 days" / "in 4 weeks", counted from the discharge date   -> estimated, says so
//   - "within 2 weeks", counted from the discharge date             -> a "book by" reminder, says so
// A visit with no usable date is left out of the file and listed in `undated`.

import type { DatedFollowUp, DischargeRecord, FollowUp, FollowUpCalendar } from "@halo/shared";
import { localDate } from "./time.js";

const WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 };

const addDays = (ymd: string, days: number) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
};

const validYmd = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) ? s : undefined);

/** "in 7 days", "within 2 weeks", "in one month" -> days and whether it's a deadline. */
export function parseRelative(s: string): { days: number; within: boolean } | null {
  const m = /\b(in|within)\s+(\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|twelve)\s*-?\s*(day|days|wk|wks|week|weeks|month|months)\b/i.exec(s);
  if (!m) return null;
  const n = /^\d+$/.test(m[2]) ? Number(m[2]) : WORDS[m[2].toLowerCase()];
  if (!n) return null;
  const unit = m[3].toLowerCase();
  const days = unit.startsWith("d") ? n : unit.startsWith("w") ? n * 7 : n * 30;
  return { days, within: m[1].toLowerCase() === "within" };
}

export function datedFollowUps(r: DischargeRecord, now = new Date()): FollowUpCalendar {
  const byLine = new Map(r.lines.map((l) => [l.id, l.text]));
  const base = validYmd(r.discharged) ?? localDate(now);
  const visits: DatedFollowUp[] = [];
  const undated: FollowUpCalendar["undated"] = [];

  for (const f of r.followUps as FollowUp[]) {
    const paperText = f.sources.map((s) => byLine.get(s)).filter(Boolean).join(" ") || f.text;
    const exact = validYmd(f.dueDate);
    const rel = parseRelative(`${f.when} ${paperText}`);
    const common = { id: f.id, who: f.who, when: f.when, text: f.text, paperText, sources: f.sources };
    if (exact) visits.push({ ...common, date: exact, kind: "exact" });
    else if (rel) visits.push({ ...common, date: addDays(base, rel.days), kind: rel.within ? "book_by" : "estimated" });
    else undated.push({ id: f.id, who: f.who, when: f.when, text: f.text });
  }
  visits.sort((a, b) => a.date.localeCompare(b.date));
  return { visits, undated };
}

// ---- .ics writing ----

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Fold to 75 octets per line, as RFC 5545 requires (continuation lines start with a space). */
function fold(line: string): string {
  const bytes = Buffer.from(line, "utf8");
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  for (const ch of line) {
    const limit = out.length ? 74 : 75;
    if (Buffer.byteLength(cur + ch, "utf8") > limit) {
      out.push(cur);
      cur = ch;
    } else cur += ch;
  }
  out.push(cur);
  return out.join("\r\n ");
}

const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

function title(v: DatedFollowUp): string {
  const who = v.who || "Follow-up visit";
  if (v.kind === "book_by") return `Book by today: ${who}`;
  return `${v.kind === "estimated" ? "About now: " : ""}${who}`;
}

function description(v: DatedFollowUp, r: DischargeRecord): string {
  const note =
    v.kind === "exact"
      ? "The date is from your papers."
      : v.kind === "estimated"
        ? `Your papers say "${v.when || "see below"}". This date is counted from your discharge on ${r.discharged ?? "your discharge day"}, so call to confirm the exact day and time.`
        : `Your papers say "${v.when || "see below"}". Book this visit by this date if you haven't already.`;
  return [v.text, "", `Your papers say: ${v.paperText}`, note, "", "From Halo. Prototype, not medical advice. Follow your care team."].join("\n");
}

export function toIcs(r: DischargeRecord, visits: DatedFollowUp[], now = new Date()): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Day Zero//Halo//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc(`Halo follow-ups${r.patient.name ? ` (${r.patient.name})` : ""}`)}`,
  ];
  for (const v of visits) {
    const day = v.date.replace(/-/g, "");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${esc(`${r.id}-${v.id}@halo`)}`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART;VALUE=DATE:${day}`,
      `DTEND;VALUE=DATE:${addDays(v.date, 1).replace(/-/g, "")}`,
      `SUMMARY:${esc(title(v))}`,
      `DESCRIPTION:${esc(description(v, r))}`,
      "TRANSP:TRANSPARENT",
      // Reminder the day before (for "book by", two days before, so there's time to call).
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(title(v))}`,
      `TRIGGER:${v.kind === "book_by" ? "-P2D" : "-P1D"}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

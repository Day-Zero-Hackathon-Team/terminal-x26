// Mirror of packages/shared/types.ts (BUILD_PLAN 5.1), trimmed to what the tools read.
// Kept as a copy, not an import, so apps/mcp still runs when VoiceOS installs this folder on its own.
// Do not change shapes here without a team heads-up.

export type SourceId = string;

export type Line = { id: SourceId; page: number; n: number; text: string };

/** One plain-language sentence. `text` is the plain wording; the paper wording is in `sources`. */
export type Bullet = { id: string; text: string; sources: SourceId[] };

export type SectionKey = "stay" | "meds" | "home" | "followups";

export type Section = { key: SectionKey; title: string; bullets: Bullet[] };

/** A section that failed the safety check: the original lines, with "ask your care team". */
export type Fallback = { key: SectionKey; title: string; original: Line[] };

export type Slot = "morning" | "midday" | "evening" | "bedtime" | "as_needed";

export type Med = {
  name: string;
  generic: string;
  dose: string;
  route?: string;
  freq: string;
  status: "new" | "changed" | "stopped" | "continued";
  recordStatus?: "same" | "new" | "changed" | "stopped" | "not_in_record";
  note?: string;
  times: Slot[];
  plain: string;
  sideEffects: string[];
  keyWarning?: string;
  conflict?: { paper: string; record: string };
  sources: SourceId[];
};

export type WarningAction = "call_911" | "go_to_er" | "call_doctor";
export type Warning = Bullet & { action: WarningAction };
export type FollowUp = Bullet & { who: string; when: string; dueDate?: string };

export type DischargeRecord = {
  id: string;
  patient: { name: string; dob?: string; matchedRecordId?: string };
  admitted?: string;
  discharged?: string;
  hospital?: string;
  attending?: string;
  lines: Line[];
  sections: Section[];
  fallbacks: Fallback[];
  meds: Med[];
  recordOnlyMeds: { generic: string; dose?: string; sources: SourceId[] }[];
  followUps: FollowUp[];
  warnings: Warning[];
  questionsForDoctor: string[];
  lookups: Record<SourceId, { kind: "drug" | "term" | "record"; label: string; text: string }>;
  check: { pass: boolean; readingGrade: number; retries: number; issues: { bullet: string; type: string; fix?: string }[] };
};

export type DoseLog = { id: string; generic: string; takenAt: string; slot: Slot };

export type VoiceEvent = {
  id: string;
  at: number;
  tool: string;
  question?: string;
  answer: string;
  sources: SourceId[];
};

// Response shapes from 5.2 (MedLookup is our own normalised form of GET /api/meds/:name).
export type MedLookup = { found: true; med: Med } | { found: false; matches: string[] };
export type NextDose = { slot: Slot; at: string; meds: Med[]; overdue: Med[] };
export type Term = { term: string; meaning: string; plain: string };
export type AskResult = { answered: boolean; answer: string; sources: SourceId[] };
export type WarningCheck = { matched: Warning[]; action?: WarningAction | null; says?: string };
export type DoseResult = { log: DoseLog; adherence: { taken: number; due: number } };

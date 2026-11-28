// Mirror of BUILD_PLAN.md section 4.1. Swap to `../../../packages/shared/types.ts`
// once Dilan pushes it. Do not change shapes here without a team heads-up.

export type SourceId = string;

export type Line = { id: SourceId; page: number; n: number; text: string };

export type Slot = "morning" | "midday" | "evening" | "bedtime" | "as_needed";

export type Med = {
  name: string;
  generic: string;
  dose: string;
  route?: string;
  freq: string;
  status: "new" | "changed" | "stopped" | "continued";
  note?: string;
  times: Slot[];
  plain: string;
  sideEffects: string[];
  keyWarning?: string;
  conflict?: { paper: string; record: string };
  sources: SourceId[];
};

export type Item = { text: string; plain: string; sources: SourceId[] };

export type FollowUp = Item & { who: string; when: string; dueDate?: string };
export type WarningAction = "call_911" | "go_to_er" | "call_doctor";
export type WarningSign = Item & { action: WarningAction };

export type DischargeRecord = {
  id: string;
  patient: { name: string; dob?: string };
  admitted?: string;
  discharged?: string;
  hospital?: string;
  attending?: string;
  lines: Line[];
  diagnoses: Item[];
  meds: Med[];
  homeCare: Item[];
  followUps: FollowUp[];
  warningSigns: WarningSign[];
  questionsForDoctor: string[];
  check: { pass: boolean; readingGrade: number; issues: string[] };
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

// Response shapes from section 4.2.
export type MedLookup = { found: true; med: Med } | { found: false; matches: string[] };
export type NextDose = { slot: Slot; at: string; meds: Med[]; overdue: Med[] };
export type Term = { term: string; meaning: string; plain: string };
export type AskResult = { answered: boolean; answer: string; sources: SourceId[] };
export type WarningCheck = { matched: WarningSign[]; action?: WarningAction; says?: string };
export type DoseResult = { log: DoseLog; adherence: { taken: number; due: number } };

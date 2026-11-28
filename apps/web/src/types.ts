// Mirror of BUILD_PLAN.md §4.1 and §4.3. Swap to packages/shared/types.ts once it lands.
// Do not change shapes without a team heads-up.

export type SourceId = string; // "p1:L14", "p1:L22-26", "drug:furosemide", "term:BID", "record:carvedilol"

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
export type WarningSign = Item & { action: "call_911" | "go_to_er" | "call_doctor" };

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
export type Adherence = { taken: number; due: number };

export type VoiceEvent = {
  id: string;
  at: number;
  tool: string;
  question?: string;
  answer: string;
  sources: SourceId[];
};

export type ProgressStep = "reading" | "extracting" | "checking";

export type View = "summary" | "today";

export type WsEvent =
  | { type: "discharge.progress"; step: ProgressStep; detail?: string }
  | { type: "discharge.ready"; record: DischargeRecord }
  | { type: "voice.event"; event: VoiceEvent }
  | { type: "ui.highlight"; sources: SourceId[] }
  | { type: "ui.navigate"; view: "summary" | "meds" | "schedule" | "sheet" }
  | { type: "dose.logged"; log: DoseLog; adherence: Adherence };

// Shared contracts for Day One Voice. See BUILD_PLAN.md section 4.
// Frozen at 10:30. Change only with a team heads-up in the PR.

/** "p1:L14", "p1:L14-16", "drug:furosemide", "term:BID", "record:carvedilol" */
export type SourceId = string;

export type Line = { id: SourceId; page: number; n: number; text: string };

export type Slot = "morning" | "midday" | "evening" | "bedtime" | "as_needed";

export type MedStatus = "new" | "changed" | "stopped" | "continued";

export type Med = {
  /** As written, e.g. "Lasix" */
  name: string;
  /** e.g. "furosemide" */
  generic: string;
  /** e.g. "40 mg" */
  dose: string;
  /** "PO", "SL" */
  route?: string;
  /** "BID", "qHS", "PRN chest pain" */
  freq: string;
  status: MedStatus;
  /** "with food", "was 40 mg" */
  note?: string;
  /** Computed in CODE from freq, never by the model */
  times: Slot[];
  /** "Water pill. Helps your body get rid of extra fluid." */
  plain: string;
  /** Max 3, from drugs.json */
  sideEffects: string[];
  keyWarning?: string;
  /** Dose differs from hospital_record.json */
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
  /** Numbered original text: the ground truth for every source */
  lines: Line[];
  diagnoses: Item[];
  meds: Med[];
  /** Diet, activity, weigh daily... */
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

// ---- HTTP response shapes (section 4.2) ----

export type SampleInfo = { id: string; title: string };

export type NextDose = { slot: Slot; at: string; meds: Med[]; overdue: Med[] };

export type TodaySlot = { slot: Slot; at?: string; meds: { med: Med; taken: boolean }[] };

export type TermResult = { term: string; meaning: string; plain: string };

export type AskResult = { answered: boolean; answer: string; sources: SourceId[] };

export type SymptomResult = { matched: WarningSign[]; action: WarningAction | null; says: string };

export type Adherence = { taken: number; due: number };

export type DoseResult = { log: DoseLog; adherence: Adherence };

export type MedNotFound = { error: "not_found"; closeMatches: string[] };

// ---- WebSocket, server -> browser (section 4.3) ----

export type View = "summary" | "meds" | "schedule" | "sheet";

export type WsEvent =
  | { type: "discharge.progress"; step: "reading" | "extracting" | "checking"; detail?: string }
  | { type: "discharge.ready"; record: DischargeRecord }
  | { type: "voice.event"; event: VoiceEvent }
  | { type: "ui.highlight"; sources: SourceId[] }
  | { type: "ui.navigate"; view: View }
  | { type: "dose.logged"; log: DoseLog; adherence: Adherence };

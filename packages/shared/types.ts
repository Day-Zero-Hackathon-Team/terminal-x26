// Shared contracts for Halo. Mirrors BUILD_PLAN.md section 5 (5.1 types, 5.2 HTTP, 5.3 WebSocket).
// Frozen at 10:30. Change only with a team heads-up in the PR.

/** "p1:L14", "p1:L14-16", "drug:furosemide", "term:BID", "record:carvedilol" */
export type SourceId = string;

export type Line = { id: SourceId; page: number; n: number; text: string };

/** One plain-language sentence. `text` is the plain wording; the original is in `sources`. */
export type Bullet = { id: string; text: string; sources: SourceId[] };

export type SectionKey = "stay" | "meds" | "home" | "followups";

export type Section = { key: SectionKey; title: string; bullets: Bullet[] };

/** A section that failed the safety check: shown as the original lines with "Ask your care team". */
export type Fallback = { key: SectionKey; title: string; original: Line[] };

export type Slot = "morning" | "midday" | "evening" | "bedtime" | "as_needed";

export type MedStatus = "new" | "changed" | "stopped" | "continued";

export type RecordStatus = "same" | "new" | "changed" | "stopped" | "not_in_record";

export type Med = {
  /** As written on the papers, e.g. "Lasix" */
  name: string;
  generic: string;
  /** Copied exactly from the papers, e.g. "40 mg" */
  dose: string;
  route?: string;
  /** "BID", "qHS", "q5min PRN chest pain" */
  freq: string;
  /** What the papers say */
  status: MedStatus;
  /** Compared with hospital_records.db */
  recordStatus?: RecordStatus;
  note?: string;
  /** Computed in CODE from freq, never by the model */
  times: Slot[];
  /** From drug_reference.plain_purpose */
  plain: string;
  /** Max 3 */
  sideEffects: string[];
  keyWarning?: string;
  /** Dose differs from the hospital record and the papers don't say it changed */
  conflict?: { paper: string; record: string };
  sources: SourceId[];
};

export type WarningAction = "call_911" | "go_to_er" | "call_doctor";

export type Warning = Bullet & { action: WarningAction };

export type FollowUp = Bullet & { who: string; when: string; dueDate?: string };

export type RecordOnlyMed = { generic: string; dose?: string; sources: SourceId[] };

export type LookupKind = "drug" | "term" | "record";

export type Lookup = { kind: LookupKind; label: string; text: string };

export type SafetyIssue = { bullet: string; type: string; fix?: string };

export type DischargeRecord = {
  id: string;
  patient: { name: string; dob?: string; matchedRecordId?: string };
  admitted?: string;
  discharged?: string;
  hospital?: string;
  attending?: string;
  /** Ground truth for every p-source */
  lines: Line[];
  sections: Section[];
  fallbacks: Fallback[];
  meds: Med[];
  /** In the hospital record, not on the papers */
  recordOnlyMeds: RecordOnlyMed[];
  followUps: FollowUp[];
  warnings: Warning[];
  questionsForDoctor: string[];
  /** For the "Where does this come from?" panel, keyed by drug:/term:/record: source ids */
  lookups: Record<SourceId, Lookup>;
  check: { pass: boolean; readingGrade: number; retries: number; issues: SafetyIssue[] };
};

export type AgentName = "scan" | "extract" | "lookup" | "simplify" | "safety";

export type JobStep = {
  agent: AgentName;
  status: "waiting" | "running" | "done" | "failed";
  detail?: string;
};

export type AgentMsg = {
  at: number;
  from: string;
  to: string;
  kind: "handoff" | "critique" | "retry" | "fallback" | "info";
  text: string;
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

// ---- HTTP response shapes (section 5.2) ----

export type DbReady = { ready: boolean; rows: number; seededAt?: string };

export type ServerStatus = {
  llm: boolean;
  dbs: { drugs: DbReady; terms: DbReady; hospital: DbReady };
  vision: boolean;
};

export type Sample = { id: string; title: string; text: string };

export type JobStatus = "running" | "done" | "failed" | "rescan";

export type RescanPage = { page: number; problem: string };

export type Job = {
  status: JobStatus;
  steps: JobStep[];
  messages: AgentMsg[];
  record?: DischargeRecord;
  rescan?: RescanPage[];
};

/** `/api/summary/:section`. Sections and warnings return bullets; questions return plain strings. */
export type SummaryKey = SectionKey | "warnings" | "questions";

export type NextDose = { slot: Slot; at: string; meds: Med[]; overdue: Med[] };

export type TodaySlot = { slot: Slot; at?: string; meds: { med: Med; taken: boolean }[] };

export type TermResult = { term: string; meaning: string; plain: string };

export type AskResult = { answered: boolean; answer: string; sources: SourceId[] };

export type SymptomResult = { matched: Warning[]; action: WarningAction | null; says: string };

export type Adherence = { taken: number; due: number };

export type DoseResult = { log: DoseLog; adherence: Adherence };

export type MedNotFound = { error: "not_found"; closeMatches: string[] };

/** `GET /api/followups`. Calendar files: `/api/followups.ics` (all) and `/api/followups/:id.ics` (one). */
export type DatedFollowUp = {
  id: string;
  who: string;
  when: string;
  text: string;
  /** YYYY-MM-DD */
  date: string;
  /** exact = date on the papers; estimated = counted from discharge ("in 7 days"); book_by = deadline ("within 2 weeks") */
  kind: "exact" | "estimated" | "book_by";
  paperText: string;
  sources: SourceId[];
};

export type FollowUpCalendar = {
  visits: DatedFollowUp[];
  undated: { id: string; who: string; when: string; text: string }[];
};

// ---- WebSocket, server -> every connected browser (section 5.3) ----

export type View = "summary" | "meds" | "today" | "sheet";

export type WsEvent =
  | { type: "job.step"; jobId: string; step: JobStep }
  | { type: "job.message"; jobId: string; msg: AgentMsg }
  | { type: "job.rescan"; jobId: string; pages: RescanPage[] }
  | { type: "discharge.ready"; record: DischargeRecord }
  | { type: "voice.event"; event: VoiceEvent }
  | { type: "ui.highlight"; sources: SourceId[] }
  | { type: "ui.navigate"; view: View }
  | { type: "ui.readAloud"; section: SectionKey | "warnings" }
  | { type: "dose.logged"; log: DoseLog; adherence: Adherence };

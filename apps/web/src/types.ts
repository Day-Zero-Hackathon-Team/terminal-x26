// Mirror of BUILD_PLAN.md §5.1 and §5.3 (the version on main). Swap to packages/shared/types.ts once it matches.
// lib/normalize.ts also accepts the older shape (diagnoses / homeCare / warningSigns, discharge.progress).

export type SourceId = string; // "p1:L14", "p1:L14-16", "drug:furosemide", "term:BID", "record:carvedilol"

export type Line = { id: SourceId; page: number; n: number; text: string };

export type SectionKey = "stay" | "meds" | "home" | "followups";
export type Bullet = { id: string; text: string; sources: SourceId[] };
export type Section = { key: SectionKey; title: string; bullets: Bullet[] };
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

export type Warning = Bullet & { action: "call_911" | "go_to_er" | "call_doctor" };
export type FollowUp = Bullet & { who: string; when: string; dueDate?: string };

/** GET /api/followups (mirrors packages/shared). exact = date on the papers; estimated = counted from discharge; book_by = deadline. */
export type DatedFollowUp = {
  id: string;
  who: string;
  when: string;
  text: string;
  date: string;
  kind: "exact" | "estimated" | "book_by";
  paperText: string;
  sources: string[];
};
export type FollowUpCalendar = { visits: DatedFollowUp[]; undated: { id: string; who: string; when: string; text: string }[] };
export type Lookup = { kind: "drug" | "term" | "record"; label: string; text: string };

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
  lookups: Record<SourceId, Lookup>;
  check: { pass: boolean; readingGrade: number; retries: number; issues: { bullet: string; type: string; fix?: string }[] };
};

export type Agent = "scan" | "extract" | "lookup" | "simplify" | "safety";
export type JobStep = { agent: Agent; status: "waiting" | "running" | "done" | "failed"; detail?: string };
export type AgentMsg = { at: number; from: string; to: string; kind: "handoff" | "critique" | "retry" | "fallback" | "info"; text: string };
export type Rescan = { page: number; problem: string };

export type DoseLog = { id: string; generic: string; takenAt: string; slot: Slot };
export type Adherence = { taken: number; due: number };

export type VoiceEvent = { id: string; at: number; tool: string; question?: string; answer: string; sources: SourceId[] };

export type ReadAloudKey = SectionKey | "warnings" | "questions";

export type WsEvent =
  | { type: "job.step"; jobId: string; step: JobStep }
  | { type: "job.message"; jobId: string; msg: AgentMsg }
  | { type: "job.rescan"; jobId: string; pages: Rescan[] }
  | { type: "discharge.ready"; record: DischargeRecord }
  | { type: "voice.event"; event: VoiceEvent }
  | { type: "ui.highlight"; sources: SourceId[] }
  | { type: "ui.navigate"; view: "summary" | "meds" | "today" | "sheet" }
  | { type: "ui.readAloud"; section: ReadAloudKey }
  | { type: "dose.logged"; log: DoseLog; adherence: Adherence };

export type ServerStatus = {
  claude?: boolean;
  vision?: boolean;
  dbs?: Partial<Record<"drugs" | "terms" | "hospital", { ready: boolean; rows: number; seededAt?: string }>>;
};

export type AskResult = { answered: boolean; answer: string; sources: SourceId[] };
export type Sample = { id: string; title: string; text?: string };

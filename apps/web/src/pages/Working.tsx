import { Link, Navigate } from "react-router-dom";
import { AGENTS, useStore } from "../store";
import { PageHeader } from "../components/Layout";
import { AlertIcon, CheckIcon } from "../components/icons";
import { ART } from "../lib/art";
import type { Agent, AgentMsg, JobStep } from "../types";

const STEP_INFO: Record<Agent, { title: string; what: string }> = {
  scan: { title: "Scan", what: "Reading the photos of each page" },
  extract: { title: "Extract", what: "Finding medicines, warning signs and visits, each tied to its line" },
  lookup: { title: "Lookup", what: "Drug labels, medical terms and your hospital record" },
  simplify: { title: "Simplify", what: "Writing it in plain words, grade 6" },
  safety: { title: "Safety checker", what: "Comparing every bullet with its source line" },
};

const KIND = { handoff: "→", critique: "Critique", retry: "Retry", fallback: "Fallback", info: "Note" } as const;

export function Working() {
  const { job, record } = useStore();
  if (!job) return <Navigate to={record ? "/summary" : "/add"} replace />;

  const revisions = (a: Agent) => {
    const n = job.messages.filter((m) => (m.kind === "retry" || m.kind === "critique") && m.to.toLowerCase().startsWith(a)).length;
    const fromDetail = /revision\s+(\d+)/i.exec(job.steps[a].detail ?? "");
    return Math.max(n, fromDetail ? Number(fromDetail[1]) : 0);
  };
  const done = AGENTS.filter((a) => job.steps[a].status === "done").length;
  const failed = AGENTS.some((a) => job.steps[a].status === "failed") || !!job.error;

  return (
    <div>
      <PageHeader title="Working on it" eyebrow="Step 2 of 2" art={ART.steps}>
        <p className="mt-3 font-body text-xl text-ink/75">Usually under a minute.</p>
      </PageHeader>

      {job.rescan.length > 0 && (
        <div role="alert" className="mb-6 flex flex-wrap items-center gap-4 rounded-2xl border border-ink bg-lime p-5">
          <AlertIcon className="shrink-0" />
          <p className="flex-1 font-body text-lg">{job.rescan.map((r) => `Page ${r.page}: ${r.problem}.`).join(" ")} Please retake {job.rescan.length > 1 ? "those pages" : "that page"}.</p>
          <Link to="/add" className="btn-primary">Retake</Link>
        </div>
      )}
      {job.error && (
        <div role="alert" className="mb-6 rounded-2xl border border-ink bg-lime p-5 font-body text-lg">
          We couldn’t read those papers: {job.error}. <Link to="/add" className="font-semibold underline">Try again</Link>
        </div>
      )}

      <div className="grid gap-6 @4xl:grid-cols-[1.1fr_1fr]">
        <section aria-label="Steps" className="card p-5 @3xl:p-6" aria-live="polite">
          <div className="mb-4 h-2.5 overflow-hidden rounded-full bg-sky-100" role="progressbar" aria-valuemin={0} aria-valuemax={AGENTS.length} aria-valuenow={done} aria-label="Steps done">
            <div className={`h-full rounded-full bg-sky-700 transition-[width] duration-500 ease-out ${done < AGENTS.length && !failed ? "ai-sheen" : ""}`} style={{ width: `${(done / AGENTS.length) * 100}%` }} />
          </div>
          <ol className="space-y-2">
            {AGENTS.map((a) => <StepRow key={a} step={job.steps[a]} revisions={revisions(a)} />)}
          </ol>
          {done === AGENTS.length && (
            <p role="status" className="mt-4 flex items-center gap-2 rounded-2xl bg-sky-900 p-4 text-lg font-semibold text-white motion-safe:animate-fadeup">
              <CheckIcon /> All checked. Opening your summary…
            </p>
          )}
          {failed && !job.error && <p className="mt-4 font-body">One step failed. The parts that couldn’t be checked will be shown exactly as written, with “Ask your care team”.</p>}
        </section>

        <section aria-label="What the agents are saying" className="card p-5 @3xl:p-6">
          <h2 className="h-display text-2xl">Activity</h2>
          {job.messages.length === 0 ? (
            <p className="mt-3 font-body text-ink/75">Handoffs, critiques and rewrites show up here.</p>
          ) : (
            <ol className="mt-3 space-y-3">
              {job.messages.slice().reverse().map((m, i) => <MsgRow key={`${m.at}-${i}`} m={m} />)}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

function StepRow({ step, revisions }: { step: JobStep; revisions: number }) {
  const info = STEP_INFO[step.agent];
  const s = step.status;
  return (
    <li className={`flex items-center gap-4 rounded-2xl p-3 transition-colors duration-300 ${s === "running" ? "ai-sheen bg-sky-100" : s === "failed" ? "border border-ink bg-lime" : ""}`}>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${s === "done" ? "bg-sky-900 text-white" : s === "running" ? "border-[3px] border-sky-700 border-t-transparent motion-safe:animate-spin" : s === "failed" ? "bg-ink text-lime" : "border-2 border-ink/40"}`}>
        {s === "done" && <CheckIcon className="motion-safe:animate-pop" />}
        {s === "failed" && <AlertIcon />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2 text-lg font-bold">
          {info.title}
          {revisions > 0 && <span className="rounded-full bg-white px-2.5 py-0.5 text-sm font-semibold text-sky-900">revision {revisions}</span>}
          <span className="sr-only">: {s}</span>
        </span>
        <span className="block text-ink/75">{step.detail ?? info.what}</span>
      </span>
      <span className="hidden text-sm font-medium text-ink/75 @2xl:block">{{ waiting: "Waiting", running: "Working…", done: "Done", failed: "Needs a look" }[s]}</span>
    </li>
  );
}

function MsgRow({ m }: { m: AgentMsg }) {
  const loud = m.kind === "critique" || m.kind === "fallback";
  return (
    <li className={`rounded-2xl p-3 motion-safe:animate-fadeup ${loud ? "border border-ink bg-lime" : "bg-paper"}`}>
      <p className="text-sm font-semibold">
        {m.from} <span aria-hidden="true">→</span><span className="sr-only">to</span> {m.to}
        {m.kind !== "handoff" && <span className="ml-2 rounded-full bg-white px-2 py-0.5 text-xs">{KIND[m.kind]}</span>}
      </p>
      <p className="mt-1 font-body">{m.text}</p>
    </li>
  );
}

import { useEffect, useMemo, type ReactNode } from "react";
import { useStore } from "../store";
import { expandAll, overlaps } from "../lib/sources";
import { SLOTS } from "../lib/schedule";
import { SourceToggle } from "../components/Sources";
import { ConflictTag, StatusTag } from "../components/Tags";
import { ReadAloud } from "../components/Speak";
import { AlertIcon, CalendarIcon, CheckIcon, PhoneIcon, PillIcon } from "../components/icons";
import type { Item, Med, SourceId } from "../types";

const fmtDate = (iso?: string) =>
  iso ? new Date(iso + "T12:00:00").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) : undefined;

/** Glows when a voice answer (ui.highlight) cites any of this item's sources. */
function Glow({ sources, children, className = "" }: { sources: SourceId[]; children: ReactNode; className?: string }) {
  const { highlight, highlightAt } = useStore();
  const lit = useMemo(() => expandAll(highlight), [highlight]);
  const on = highlight.length > 0 && overlaps(sources, lit);
  return (
    <div key={on ? highlightAt : 0} className={`${className} ${on ? "ring-[3px] ring-sky-700 motion-safe:animate-glow" : ""}`}>
      {children}
    </div>
  );
}

function Section({ id, title, children, action }: { id: string; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <h2 id={`${id}-h`} className="h-display text-3xl @3xl:text-4xl">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function SummaryView() {
  const { record, focusSection } = useStore();

  useEffect(() => {
    if (!focusSection) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById(focusSection)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }, [focusSection]);

  if (!record) return null;
  const { patient, hospital, discharged, attending, check } = record;
  const meds = [...record.meds].sort((a, b) => rank(a) - rank(b));

  return (
    <div className="space-y-10">
      <header>
        <h1 className="h-display text-5xl leading-none @3xl:text-6xl">{patient.name}</h1>
        <p className="mt-2 font-body text-lg text-ink/75">
          {[hospital, discharged && `home since ${fmtDate(discharged)}`, attending].filter(Boolean).join(" · ")}
        </p>
        {check.pass && (
          <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-sky-900">
            <CheckIcon /> Checked against your papers
          </p>
        )}
      </header>

      <GetHelp />

      <Section id="why" title="Why you were there">
        <ItemList items={record.diagnoses} />
      </Section>

      <Section id="medicines" title="Your medicines"
        action={<span className="text-ink/75">{meds.filter((m) => m.status !== "stopped").length} to take</span>}>
        <div className="grid gap-3">
          {meds.map((m) => <MedCard key={m.generic} med={m} />)}
        </div>
      </Section>

      <Section id="home" title="At home">
        <ItemList items={record.homeCare} />
      </Section>

      <Section id="followups" title="Follow-ups">
        <ul className="card divide-y divide-sky-100 py-2">
          {record.followUps.map((f) => (
            <li key={f.text}>
              <Glow sources={f.sources} className="flex gap-4 rounded-2xl py-4">
                <span className="mt-0.5 text-sky-700"><CalendarIcon /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-semibold">{f.who} <span className="font-medium text-sky-700">· {fmtDate(f.dueDate) ?? f.when}</span></p>
                  <p className="mt-1 font-body text-lg leading-relaxed">{f.plain}</p>
                  <SourceToggle ids={f.sources} />
                </div>
              </Glow>
            </li>
          ))}
        </ul>
      </Section>

      {record.questionsForDoctor.length > 0 && (
        <Section id="questions" title="Questions for your doctor">
          <ol className="card list-decimal space-y-2 pl-10 font-body text-lg">
            {record.questionsForDoctor.map((q) => <li key={q}>{q}</li>)}
          </ol>
        </Section>
      )}
    </div>
  );
}

const rank = (m: Med) => (m.conflict ? 0 : { new: 1, changed: 2, continued: 3, stopped: 4 }[m.status]);

function ItemList({ items }: { items: Item[] }) {
  return (
    <ul className="card divide-y divide-sky-100 py-2">
      {items.map((item) => (
        <li key={item.text}>
          <Glow sources={item.sources} className="rounded-2xl py-3">
            <p className="font-body text-lg leading-relaxed">{item.plain}</p>
            <div className="-ml-1 flex flex-wrap items-center gap-x-4">
              <SourceToggle ids={item.sources} />
              <ReadAloud text={item.plain} />
            </div>
          </Glow>
        </li>
      ))}
    </ul>
  );
}

function MedCard({ med }: { med: Med }) {
  const stopped = med.status === "stopped";
  const when = SLOTS.filter((s) => med.times.includes(s.slot)).map((s) => s.label.toLowerCase());
  return (
    <Glow sources={med.sources} className={`card space-y-3 p-5 ${med.conflict ? "border-2 border-ink" : ""} ${stopped ? "bg-paper" : ""}`}>
      <div className="flex flex-wrap items-start gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${med.conflict ? "bg-lime text-ink" : "bg-sky-100 text-sky-700"}`}>
          {med.conflict ? <AlertIcon /> : <PillIcon />}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className={`text-2xl font-bold first-letter:uppercase ${stopped ? "line-through decoration-2" : ""}`}>{med.generic}</h3>
          <p className="text-ink/75">
            {med.name !== med.generic && <span className="capitalize">{med.name}</span>}
            {med.dose && ` · ${med.dose}`}
            {when.length > 0 && ` · ${when.join(" + ")}`}
            {med.note && ` · ${med.note}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {med.conflict && <ConflictTag />}
          <StatusTag status={med.status} />
        </div>
      </div>

      {med.conflict && (
        <p className="rounded-2xl border border-ink bg-lime p-4 font-body text-lg leading-relaxed">
          Your papers say <strong>{med.conflict.paper}</strong>, but your hospital record says <strong>{med.conflict.record}</strong>.
          Please check with your care team before your next dose.
        </p>
      )}

      <p className="font-body text-lg leading-relaxed">{med.plain}</p>
      {med.keyWarning && (
        <p className="flex gap-2 font-body leading-relaxed"><AlertIcon className="mt-1 shrink-0 text-sky-900" /> {med.keyWarning}</p>
      )}
      <SourceToggle ids={med.sources} label="Details">
        {med.sideEffects.length > 0 && (
          <p className="font-body"><span className="font-semibold">Common side effects:</span> {med.sideEffects.join(", ")}</p>
        )}
        <p className="label">From your papers</p>
      </SourceToggle>
    </Glow>
  );
}

function GetHelp() {
  const { record } = useStore();
  if (!record) return null;
  const urgent = record.warningSigns.filter((w) => w.action !== "call_doctor");
  const doctor = record.warningSigns.filter((w) => w.action === "call_doctor");
  return (
    <section aria-labelledby="help-h" className="rounded-[2rem] bg-ink p-6 text-white @3xl:p-8">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.08em] text-lime">When to get help</p>
          <h2 id="help-h" className="h-display mt-1 text-3xl @3xl:text-4xl">Call 911 or go to the ER if you have:</h2>
        </div>
        <a href="tel:911" className="btn min-h-14 bg-lime px-8 text-lg text-ink hover:bg-white">
          <PhoneIcon /> Call 911
        </a>
      </div>
      <ul className="mt-4 divide-y divide-white/15">
        {urgent.map((w) => (
          <li key={w.text}>
            <Glow sources={w.sources} className="rounded-2xl py-2">
              <p className="flex gap-3 font-body text-lg leading-relaxed">
                <span className="mt-1 text-lime"><AlertIcon /></span>
                {w.plain}
              </p>
              <div className="pl-8"><SourceToggle ids={w.sources} dark /></div>
            </Glow>
          </li>
        ))}
      </ul>
      {doctor.length > 0 && (
        <>
          <h3 className="mt-6 text-xl font-semibold">Call your doctor if:</h3>
          <ul className="mt-2 divide-y divide-white/15">
            {doctor.map((w) => (
              <li key={w.text}>
                <Glow sources={w.sources} className="rounded-2xl py-2">
                  <p className="font-body text-lg leading-relaxed">{w.plain}</p>
                  <SourceToggle ids={w.sources} dark />
                </Glow>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

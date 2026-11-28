import { useEffect, useMemo, type ReactNode } from "react";
import { useStore } from "../store";
import { expandAll, linesFor, overlaps } from "../lib/sources";
import { SLOTS } from "../lib/schedule";
import { SourceToggle } from "../components/Sources";
import { ConflictTag, StatusTag } from "../components/Tags";
import { ReadAloud } from "../components/Speak";
import { AlertIcon, CalendarIcon, ChatIcon, CheckIcon, DocIcon, PhoneIcon, PillIcon } from "../components/icons";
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
                <span className="bubble h-11 w-11 bg-sky-100 text-sky-700"><CalendarIcon /></span>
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

/** Figma "Medicines" row: white 20px row, round icon bubble, name + dose, status pill. Conflict = lime row with ink edge. */
function MedCard({ med }: { med: Med }) {
  const stopped = med.status === "stopped";
  const when = SLOTS.filter((s) => med.times.includes(s.slot)).map((s) => s.label.toLowerCase());
  return (
    <Glow sources={med.sources}
      className={`space-y-3 rounded-row p-4 shadow-glass ${med.conflict ? "border-[1.5px] border-ink bg-lime" : "border border-sky-100 bg-white"}`}>
      <div className="flex flex-wrap items-center gap-3">
        <span className={`bubble h-11 w-11 ${med.conflict ? "bg-white text-ink" : "bg-sky-100 text-sky-700"}`}>
          {med.conflict ? <AlertIcon /> : <PillIcon />}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className={`break-words text-xl font-semibold first-letter:uppercase ${stopped ? "line-through decoration-2" : ""}`}>{med.generic}</h3>
          <p className="text-ink/75">
            {[
              med.name !== med.generic ? med.name.charAt(0).toUpperCase() + med.name.slice(1) : null,
              stopped ? "Don’t take this anymore" : med.dose,
              !stopped && when.length > 0 ? when.join(" + ") : null,
              !stopped ? med.note : null,
            ].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {med.conflict ? <ConflictTag /> : <StatusTag status={med.status} />}
        </div>
      </div>

      {med.conflict && (
        <p className="flex gap-3 rounded-2xl bg-sky-100 px-4 py-3 font-body text-lg leading-relaxed">
          <ChatIcon className="mt-1 shrink-0 text-sky-900" />
          <span>
            Your papers say <strong>{med.conflict.paper}</strong>, but your hospital record says <strong>{med.conflict.record}</strong>.
            Please check with your care team before your next dose.
          </span>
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

/** Figma "Get help" screen: Ink panel, Deep Sky warning rows with lime alert bubbles, lime Call 911, one source line. */
function GetHelp() {
  const { record } = useStore();
  if (!record) return null;
  const urgent = record.warningSigns.filter((w) => w.action !== "call_doctor");
  const doctor = record.warningSigns.filter((w) => w.action === "call_doctor");
  return (
    <section aria-labelledby="help-h" className="rounded-glass bg-ink p-6 text-white shadow-lift @3xl:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.08em] text-lime">When to get help</p>
          <h2 id="help-h" className="h-display mt-1 text-3xl @3xl:text-4xl">Call 911 or go to the ER if you have:</h2>
        </div>
        <a href="tel:911" className="btn min-h-14 bg-lime px-8 text-xl font-bold text-ink hover:bg-white">
          <PhoneIcon /> Call 911
        </a>
      </div>
      <ul className="mt-5 grid grid-cols-1 gap-2.5 @3xl:grid-cols-2">
        {urgent.map((w) => (
          <li key={w.text} className="min-w-0">
            <Glow sources={w.sources} className="flex h-full items-center gap-3 rounded-[1.125rem] bg-sky-900 p-3.5">
              <span className="bubble h-9 w-9 bg-lime text-ink"><AlertIcon /></span>
              <p className="min-w-0 break-words font-body text-lg leading-snug">{w.plain}</p>
            </Glow>
          </li>
        ))}
      </ul>
      {doctor.length > 0 && (
        <>
          <h3 className="mt-6 text-lg font-semibold">Call your doctor if:</h3>
          <ul className="mt-2.5 grid grid-cols-1 gap-2.5 @3xl:grid-cols-2">
            {doctor.map((w) => (
              <li key={w.text} className="min-w-0">
                <Glow sources={w.sources} className="h-full rounded-[1.125rem] border-[1.5px] border-white/70 p-3.5">
                  <p className="font-body text-lg leading-snug">{w.plain}</p>
                </Glow>
              </li>
            ))}
          </ul>
        </>
      )}
      <HelpSource ids={record.warningSigns.flatMap((w) => w.sources)} />
    </section>
  );
}

/** "From page 1, lines 22–26 of your papers" — one link for the whole panel (Figma), opens those lines on the sheet. */
function HelpSource({ ids }: { ids: SourceId[] }) {
  const { record, showSources } = useStore();
  if (!record) return null;
  const lines = linesFor(ids, record.lines);
  if (!lines.length) return null;
  const ns = lines.map((l) => l.n).sort((a, b) => a - b);
  const pages = [...new Set(lines.map((l) => l.page))].join(" and ");
  const where = ns.length > 1 ? `lines ${ns[0]}–${ns[ns.length - 1]}` : `line ${ns[0]}`;
  return (
    <button type="button" onClick={() => showSources(ids)}
      aria-label={`From page ${pages}, ${where} of your papers. Show them on the original sheet.`}
      className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full text-left text-sm text-white/80 underline-offset-4 hover:text-white hover:underline">
      <DocIcon /> From page {pages}, {where} of your papers
    </button>
  );
}

import { useEffect, useMemo, type ReactNode } from "react";
import { useStore } from "../store";
import { expandAll, linesFor, overlaps } from "../lib/sources";
import { SLOTS } from "../lib/schedule";
import { SourceRow } from "../components/Sources";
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

/** Dashboard card: title, one short line, optional action on the right. */
function Section({ id, title, sub, children, action, className = "" }: { id: string; title: string; sub?: ReactNode; children: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className={`card scroll-mt-24 space-y-5 p-6 @3xl:p-7 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={`${id}-h`} className="h-display text-2xl">{title}</h2>
          {sub && <p className="mt-1 text-ink/75">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

const ROW = "rounded-2xl bg-paper p-4";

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
  const toTake = meds.filter((m) => m.status !== "stopped").length;
  const col = "contents @5xl:flex @5xl:flex-col @5xl:gap-6";

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="h-display text-4xl">{patient.name}</h1>
          <p className="mt-1 text-ink/75">
            {[hospital, discharged && `home since ${fmtDate(discharged)}`, attending].filter(Boolean).join(" · ")}
          </p>
        </div>
        {check.pass && (
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-medium text-sky-900 ring-1 ring-sky-100">
            <CheckIcon /> Checked against your papers
          </p>
        )}
      </header>

      {/* Wide: two balanced columns. Narrow: one column in safety order (help, medicines, then the rest). */}
      <div className="flex flex-col gap-6 @5xl:grid @5xl:grid-cols-2 @5xl:items-start">
        <div className={col}>
          <GetHelp />
          <Section className="order-3 @5xl:order-none" id="why" title="Why you were there" action={<ReadAloud text={record.diagnoses.map((d) => d.plain).join(" ")} />}>
            <ItemList items={record.diagnoses} />
          </Section>
          <Section className="order-5 @5xl:order-none" id="followups" title="Follow-ups">
            <ul className="space-y-2.5">
              {record.followUps.map((f) => (
                <li key={f.text}>
                  <Glow sources={f.sources} className={ROW}>
                    <SourceRow ids={f.sources}>
                      <div className="flex items-start gap-3">
                        <span className="bubble h-10 w-10 bg-white text-sky-700"><CalendarIcon /></span>
                        <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                          <p className="font-semibold">{f.who}</p>
                          <p className="text-sm font-medium text-sky-700">{fmtDate(f.dueDate) ?? f.when}</p>
                          <p className="mt-1 text-ink/75">{f.plain}</p>
                        </div>
                      </div>
                    </SourceRow>
                  </Glow>
                </li>
              ))}
            </ul>
          </Section>
          {record.questionsForDoctor.length > 0 && (
            <Section className="order-6 @5xl:order-none" id="questions" title="Questions for your doctor" sub="Bring these to your next visit">
              <ol className="space-y-2.5">
                {record.questionsForDoctor.map((q, i) => (
                  <li key={q} className={`${ROW} flex gap-3`}>
                    <span className="bubble h-7 w-7 bg-white text-sm font-semibold text-sky-700">{i + 1}</span>
                    <span>{q}</span>
                  </li>
                ))}
              </ol>
            </Section>
          )}
        </div>

        <div className={col}>
          <Section className="order-2 @5xl:order-none" id="medicines" title="Your medicines" sub={`${toTake} to take · checked against your hospital record`}>
            <ul className="space-y-2.5">
              {meds.map((m) => <li key={m.generic}><MedCard med={m} /></li>)}
            </ul>
          </Section>
          <Section className="order-4 @5xl:order-none" id="home" title="At home" sub="Your daily routine" action={<ReadAloud text={record.homeCare.map((d) => d.plain).join(" ")} />}>
            <ItemList items={record.homeCare} />
          </Section>
        </div>
      </div>
    </div>
  );
}

const rank = (m: Med) => (m.conflict ? 0 : { new: 1, changed: 2, continued: 3, stopped: 4 }[m.status]);

function ItemList({ items }: { items: Item[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item) => (
        <li key={item.text}>
          <Glow sources={item.sources} className={ROW}>
            <SourceRow ids={item.sources}>
              <p className="leading-relaxed">{item.plain}</p>
            </SourceRow>
          </Glow>
        </li>
      ))}
    </ul>
  );
}

/** Medicine row: icon bubble, name + dose, status pill; lime with an Ink edge when the dose conflicts. */
function MedCard({ med }: { med: Med }) {
  const stopped = med.status === "stopped";
  const when = SLOTS.filter((s) => med.times.includes(s.slot)).map((s) => s.label.toLowerCase());
  return (
    <Glow sources={med.sources} className={`rounded-2xl p-4 ${med.conflict ? "border-[1.5px] border-ink bg-lime" : "bg-paper"}`}>
      <SourceRow ids={med.sources} detailsLabel={`More about ${med.generic}: side effects and where this comes from`}
        details={med.sideEffects.length > 0 && (
          <p><span className="font-semibold">Common side effects:</span> {med.sideEffects.join(", ")}</p>
        )}>
        <div className="flex items-start gap-3">
          <span className={`bubble h-10 w-10 ${med.conflict ? "bg-white text-ink" : "bg-white text-sky-700"}`}>
            {med.conflict ? <AlertIcon /> : <PillIcon />}
          </span>
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className={`min-w-0 text-lg font-semibold first-letter:uppercase ${stopped ? "line-through decoration-2" : ""}`}>{med.generic}</h3>
              {med.conflict ? <ConflictTag /> : <StatusTag status={med.status} />}
            </div>
            <p className="text-sm text-ink/75">
              {[
                med.name !== med.generic ? med.name.charAt(0).toUpperCase() + med.name.slice(1) : null,
                stopped ? "Don’t take this anymore" : med.dose,
                !stopped && when.length > 0 ? when.join(" + ") : null,
                !stopped ? med.note : null,
              ].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-2 leading-relaxed">{med.plain}</p>
            {med.keyWarning && (
              <p className="mt-1.5 flex gap-2 text-sm font-medium"><AlertIcon className="mt-0.5 shrink-0 text-sky-900" /> {med.keyWarning}</p>
            )}
          </div>
        </div>
      </SourceRow>
      {med.conflict && (
        <p className="mt-3 flex gap-3 rounded-xl bg-white/80 px-3.5 py-3 leading-relaxed">
          <ChatIcon className="mt-0.5 shrink-0 text-sky-900" />
          <span>
            Your papers say <strong>{med.conflict.paper}</strong>, but your hospital record says <strong>{med.conflict.record}</strong>.
            Please check with your care team before your next dose.
          </span>
        </p>
      )}
    </Glow>
  );
}

/** When to get help: first card. Lime alert bubbles, Ink "Call 911", one source line for the whole card. */
function GetHelp() {
  const { record } = useStore();
  if (!record) return null;
  const urgent = record.warningSigns.filter((w) => w.action !== "call_doctor");
  const doctor = record.warningSigns.filter((w) => w.action === "call_doctor");
  return (
    <Section className="order-1 @5xl:order-none" id="help" title="When to get help" sub="Call 911 or go to the ER if you have:"
      action={
        <a href="tel:911" className="btn-ink min-h-12 px-6 text-base">
          <PhoneIcon /> Call 911
        </a>
      }>
      <ul className="space-y-2.5">
        {urgent.map((w) => (
          <li key={w.text}>
            <Glow sources={w.sources} className={`${ROW} flex items-center gap-3`}>
              <span className="bubble h-9 w-9 bg-lime text-ink"><AlertIcon /></span>
              <p className="min-w-0 break-words font-medium leading-snug">{w.plain}</p>
            </Glow>
          </li>
        ))}
      </ul>
      {doctor.length > 0 && (
        <div className="space-y-2.5">
          <h3 className="font-semibold">Call your doctor if:</h3>
          <ul className="space-y-2.5">
            {doctor.map((w) => (
              <li key={w.text}>
                <Glow sources={w.sources} className={`${ROW} flex items-center gap-3`}>
                  <span className="bubble h-9 w-9 bg-white text-sky-700"><PhoneIcon /></span>
                  <p className="min-w-0 break-words leading-snug">{w.plain}</p>
                </Glow>
              </li>
            ))}
          </ul>
        </div>
      )}
      <HelpSource ids={record.warningSigns.flatMap((w) => w.sources)} />
    </Section>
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
      className="inline-flex min-h-11 items-center gap-2 rounded-full text-left text-sm text-ink/75 underline-offset-4 hover:text-sky-700 hover:underline">
      <DocIcon /> From page {pages}, {where} of your papers
    </button>
  );
}

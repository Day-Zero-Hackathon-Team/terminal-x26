import { useEffect, useMemo, useState } from "react";
import { useScrollReveal } from "../lib/reveal";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { api } from "../lib/api";
import { PageHeader } from "../components/Layout";
import { Glow } from "../components/Glow";
import { SourceToggle } from "../components/Sources";
import { SpokenText, canSpeak, useReadAloud } from "../components/Speak";
import { AlertIcon, CalendarIcon, CheckIcon, SpeakerIcon } from "../components/icons";
import { ART } from "../lib/art";
import type { Bullet, DatedFollowUp, Fallback, Section, SectionKey } from "../types";

const ORDER: SectionKey[] = ["stay", "meds", "home", "followups"];
export const fmtDate = (iso?: string) =>
  iso ? new Date(iso + "T12:00:00").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) : undefined;

type Block = { kind: "section"; section: Section } | { kind: "fallback"; fallback: Fallback };
const keyOf = (b: Block) => (b.kind === "section" ? b.section.key : b.fallback.key);
// Dashboard columns on wide screens; ORDER_CLS keeps the reading order when they collapse to one column.
const LEFT: SectionKey[] = ["stay", "followups"];
const RIGHT: SectionKey[] = ["meds", "home"];
const ORDER_CLS: Record<SectionKey, string> = { stay: "order-1", meds: "order-2", home: "order-3", followups: "order-4" };
const ROW = "rounded-2xl p-4";

export function Summary() {
  const { record, reading } = useStore();
  const blocks = useMemo<Block[]>(() => {
    if (!record) return [];
    return ORDER.flatMap((k): Block[] => {
      const s = record.sections.find((x) => x.key === k);
      if (s) return [{ kind: "section", section: s }];
      const f = record.fallbacks.find((x) => x.key === k);
      return f ? [{ kind: "fallback", fallback: f }] : [];
    });
  }, [record]);

  // Everything read aloud, in order: bullets of each section (fallbacks read their original lines).
  const queue = useMemo(
    () => blocks.flatMap((b) => (b.kind === "section" ? b.section.bullets.map((x) => ({ id: x.id, text: x.text })) : b.fallback.original.map((l) => ({ id: l.id, text: l.text })))),
    [blocks],
  );
  const texts = useMemo(() => queue.map((q) => q.text), [queue]);
  const speech = useReadAloud(texts);

  const revealRef = useScrollReveal([!!record]);
  if (!record) return null;
  const { patient, hospital, discharged, attending, check, fallbacks } = record;
  const speakingId = speech.pos ? queue[speech.pos.item]?.id : null;

  // VoiceOS reading a section (ui.readAloud): which bullet is on now.
  const voiceId = (() => {
    if (!reading || reading.by !== "voice") return null;
    const s = record.sections.find((x) => x.key === reading.section);
    return s?.bullets[reading.index]?.id ?? null;
  })();

  const partial = fallbacks.length > 0 || !check.pass;

  return (
    <div ref={revealRef}>
      <PageHeader title="Your summary" eyebrow={patient.name}>
        <p className="mt-3 font-body text-lg text-ink/75">
          {[hospital, discharged && `home since ${fmtDate(discharged)}`, attending].filter(Boolean).join(" · ")}
        </p>
      </PageHeader>

      {/* One banner: safety status, reading level, read aloud and the way to get help. */}
      <div className="relative mb-10 overflow-hidden rounded-[2rem] bg-sky-700 bg-cover bg-center p-6 text-white shadow-lift @3xl:p-8"
        style={{ backgroundImage: `linear-gradient(100deg, rgba(10,53,184,.9), rgba(10,53,184,.25)), url(${ART.sky})` }}>
        <div className="flex flex-wrap items-center gap-3">
          {partial ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-lime px-4 py-2 font-semibold text-ink">
              <AlertIcon /> Partly checked
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-4 py-2 font-semibold backdrop-blur">
              <CheckIcon /> Every line checked against your papers
            </span>
          )}
          {check.readingGrade > 0 && <span className="rounded-full bg-white/20 px-4 py-2 font-semibold backdrop-blur">Grade {Math.round(check.readingGrade)} reading</span>}
        </div>
        {partial && (
          <p className="mt-3 max-w-2xl font-body text-white/95">
            {fallbacks.length > 0
              ? `${fallbacks.map((f) => `“${f.title}”`).join(" and ")} ${fallbacks.length > 1 ? "are" : "is"} shown exactly as written.`
              : check.issues.some((i) => i.type === "review_skipped")
                ? "The second safety review couldn’t run, so check anything that seems unclear with your care team."
                : "Some lines didn’t pass the safety check."}
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          {canSpeak() && (
            <button type="button" onClick={speech.speaking ? speech.stop : speech.start} aria-pressed={speech.speaking}
              className="btn min-h-12 bg-white px-6 text-ink hover:bg-lime">
              <SpeakerIcon /> {speech.speaking ? "Stop" : "Read it to me"}
            </button>
          )}
          <Link to="/help" className="btn min-h-12 bg-ink px-6 text-white hover:bg-sky-900">
            <AlertIcon className="text-lime" /> When to get help
            <span className="rounded-full bg-lime px-2 text-sm text-ink">{record.warnings.filter((w) => w.action !== "call_doctor").length}</span>
          </Link>
        </div>
      </div>

      {/* Wide: a two-column card dashboard. Narrow: one column in reading order. */}
      <div className="flex flex-col gap-6 @5xl:grid @5xl:grid-cols-2 @5xl:items-start">
        {[LEFT, RIGHT].map((col, i) => (
          <div key={i} className="contents @5xl:flex @5xl:flex-col @5xl:gap-6">
            {blocks.filter((b) => col.includes(keyOf(b))).map((b) =>
              b.kind === "section" ? (
                <SectionBlock key={b.section.key} section={b.section} speakingId={speakingId} word={speech.pos?.word ?? null} voiceId={voiceId}
                  className={ORDER_CLS[b.section.key]} />
              ) : (
                <FallbackBlock key={b.fallback.key} fallback={b.fallback} speakingId={speakingId} className={ORDER_CLS[b.fallback.key]} />
              ),
            )}
            {i === 0 && record.questionsForDoctor.length > 0 && (
              <section data-reveal aria-labelledby="q-h" className="card order-last space-y-4 p-6 @3xl:p-7">
                <div>
                  <h2 id="q-h" className="h-display text-2xl">Questions for your doctor</h2>
                  <p className="mt-1 text-ink/75">Bring these to your next visit</p>
                </div>
                <ol className="space-y-2.5">
                  {record.questionsForDoctor.map((q, n) => (
                    <li key={q} className="flex gap-3 rounded-2xl bg-paper p-4">
                      <span className="bubble h-7 w-7 bg-white text-sm font-semibold text-sky-700">{n + 1}</span>
                      <span className="font-body text-lg">{q}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Follow-up dates from the server, keyed by visit id. Empty when offline (the bundled sample has no server). */
function useFollowUpDates(enabled: boolean): Map<string, DatedFollowUp> {
  const { record, offline } = useStore();
  const [visits, setVisits] = useState<DatedFollowUp[]>([]);
  useEffect(() => {
    if (!enabled || !record || offline) return setVisits([]);
    let live = true;
    api.followups().then((c) => live && setVisits(c.visits)).catch(() => live && setVisits([]));
    return () => {
      live = false;
    };
  }, [enabled, record, offline]);
  return useMemo(() => new Map(visits.map((v) => [v.id, v])), [visits]);
}

/** "Tue, Dec 2" (from the papers) · "About Thu, Dec 24" (counted from discharge) · "Book by Wed, Dec 9" (deadline). */
function dateLabel(v: DatedFollowUp): { text: string; hint: string } {
  const d = fmtDate(v.date) ?? v.date;
  if (v.kind === "exact") return { text: d, hint: "Date from your papers" };
  if (v.kind === "book_by") return { text: `Book by ${d}`, hint: `Your papers say “${v.when}”` };
  return { text: `About ${d}`, hint: `Your papers say “${v.when}”. Call to confirm the day and time.` };
}

function SectionBlock({ section, speakingId, word, voiceId, className = "" }: { section: Section; speakingId: string | null; word: [number, number] | null; voiceId: string | null; className?: string }) {
  const isVisits = section.key === "followups";
  const dates = useFollowUpDates(isVisits);
  return (
    <section data-reveal aria-labelledby={`${section.key}-h`} className={`card space-y-5 p-6 @3xl:p-7 @5xl:order-none ${className}`}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id={`${section.key}-h`} className="h-display text-2xl">{section.title}</h2>
        {section.key === "meds" && <Link to="/medicines" className="font-semibold text-sky-700 underline underline-offset-4">Compare with your hospital record</Link>}
        {isVisits && (
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {dates.size > 0 && (
              <a href={api.calendarUrl()} download className="inline-flex items-center gap-1.5 font-semibold text-sky-700 underline underline-offset-4">
                <CalendarIcon /> Add all to calendar
              </a>
            )}
            <Link to="/home" className="font-semibold text-sky-700 underline underline-offset-4">Your schedule</Link>
          </span>
        )}
      </div>
      <ul className="space-y-2.5">
        {section.bullets.map((b) => (
          <BulletRow key={b.id} bullet={b} speaking={speakingId === b.id} word={speakingId === b.id ? word : null} voice={voiceId === b.id}
            visit={isVisits ? dates.get(b.id) : undefined} />
        ))}
      </ul>
    </section>
  );
}

function BulletRow({ bullet, speaking, word, voice, visit }: { bullet: Bullet; speaking: boolean; word: [number, number] | null; voice: boolean; visit?: DatedFollowUp }) {
  const label = visit && dateLabel(visit);
  return (
    <Glow as="li" sources={bullet.sources} active={speaking || voice} className={ROW} rest="bg-paper">
      <p className="font-body text-lg leading-relaxed" aria-current={speaking || voice ? "true" : undefined}>
        <SpokenText text={bullet.text} word={word} />
      </p>
      {visit && label && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 font-semibold" title={label.hint}>
            <CalendarIcon className="text-sky-700" /> {label.text}
          </span>
          <a href={api.calendarUrl(visit.id)} download
            className="font-semibold text-sky-700 underline underline-offset-4"
            aria-label={`Add ${visit.who || "this visit"} to your calendar, ${label.text}`}>
            Add to calendar
          </a>
          {visit.kind !== "exact" && <span className="w-full text-ink/75">{label.hint}</span>}
        </div>
      )}
      <SourceToggle ids={bullet.sources} />
    </Glow>
  );
}

function FallbackBlock({ fallback, speakingId, className = "" }: { fallback: Fallback; speakingId: string | null; className?: string }) {
  return (
    <section data-reveal aria-labelledby={`${fallback.key}-h`} className={`card space-y-4 border-2 border-ink p-6 @3xl:p-7 @5xl:order-none ${className}`}>
      <h2 id={`${fallback.key}-h`} className="h-display text-2xl">{fallback.title}</h2>
      <div>
        <p className="mb-4 flex items-start gap-3 rounded-2xl bg-lime p-4 font-body text-lg">
          <AlertIcon className="mt-1 shrink-0" />
          <span><strong>Ask your care team.</strong> We couldn’t rewrite this part safely, so here it is exactly as your papers say it.</span>
        </p>
        <ol className="space-y-1">
          {fallback.original.map((l) => (
            <Glow as="li" key={l.id} sources={[l.id]} active={speakingId === l.id} className="flex gap-3 rounded-xl px-2 py-1.5 font-mono leading-relaxed">
              <span className="w-8 shrink-0 text-right text-ink/75">L{l.n}</span>
              <span>{l.text}</span>
            </Glow>
          ))}
        </ol>
      </div>
    </section>
  );
}

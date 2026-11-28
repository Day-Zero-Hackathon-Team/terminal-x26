import { useEffect, useId, useMemo, useState, type ReactNode, type SVGProps } from "react";
import { useScrollReveal } from "../lib/reveal";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { api } from "../lib/api";
import { PageHeader } from "../components/Layout";
import { Glow } from "../components/Glow";
import { SourceButton, SourcePanel } from "../components/Sources";
import { SpokenText, canSpeak, useReadAloud } from "../components/Speak";
import { StatusTag } from "../components/Tags";
import {
  AlertIcon, BowlIcon, CalendarIcon, ChatIcon, CheckIcon, DropIcon, HeartIcon, HomeIcon, PillIcon, ScaleIcon, SpeakerIcon, StopIcon, WalkIcon,
} from "../components/icons";
import { ART } from "../lib/art";
import { expandAll, overlaps } from "../lib/sources";
import type { Bullet, DatedFollowUp, Fallback, FollowUp, Med, Section, SectionKey } from "../types";

const ORDER: SectionKey[] = ["stay", "meds", "home", "followups"];
export const fmtDate = (iso?: string) =>
  iso ? new Date(iso + "T12:00:00").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) : undefined;

type Block = { kind: "section"; section: Section } | { kind: "fallback"; fallback: Fallback };
const keyOf = (b: Block) => (b.kind === "section" ? b.section.key : b.fallback.key);
// Dashboard columns on wide screens; ORDER_CLS keeps the reading order when they collapse to one column.
const LEFT: SectionKey[] = ["stay", "home"];
const RIGHT: SectionKey[] = ["meds", "followups"];
const ORDER_CLS: Record<SectionKey, string> = { stay: "order-1", meds: "order-2", home: "order-3", followups: "order-4" };
const ROW = "rounded-2xl px-3.5 py-3";

/** Each card gets its own colour + icon so the sections are easy to tell apart (HALO palette only). */
type Icon = (p: SVGProps<SVGSVGElement>) => JSX.Element;
const THEME: Record<SectionKey | "questions", { icon: Icon; tile: string }> = {
  stay: { icon: HeartIcon, tile: "bg-sky-900 text-white" },
  meds: { icon: PillIcon, tile: "bg-sky-700 text-white" },
  home: { icon: HomeIcon, tile: "bg-sky-500 text-white" },
  followups: { icon: CalendarIcon, tile: "bg-lime text-ink" },
  questions: { icon: ChatIcon, tile: "bg-ink text-lime" },
};

/** Home-care tips get an icon from what they're about. */
function tipIcon(text: string): Icon {
  const t = text.toLowerCase();
  if (/weigh|scale/.test(t)) return ScaleIcon;
  if (/salt|eat|food|diet|drink|fluid|meal/.test(t)) return BowlIcon;
  if (/walk|exercise|lift|active|stairs/.test(t)) return WalkIcon;
  if (/shower|bath|swim|wash|wound/.test(t)) return DropIcon;
  if (/pill|medicine|dose/.test(t)) return PillIcon;
  return HomeIcon;
}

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

      {/* One compact banner: safety status, reading level, read aloud and the way to get help. */}
      <div className="relative mb-4 overflow-hidden rounded-3xl bg-sky-700 bg-cover bg-center px-5 py-4 text-white shadow-glass"
        style={{ backgroundImage: `linear-gradient(100deg, rgba(10,53,184,.92), rgba(10,53,184,.35)), url(${ART.sky})` }}>
        <div className="flex flex-wrap items-center gap-2.5">
          {partial ? (
            <span className="inline-flex items-center gap-2 rounded-full bg-lime px-3.5 py-1.5 text-sm font-semibold text-ink">
              <AlertIcon /> Partly checked
            </span>
          ) : (
            <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3.5 py-1.5 text-sm font-semibold backdrop-blur">
              <CheckIcon /> Every line checked against your papers
            </span>
          )}
          {check.readingGrade > 0 && <span className="rounded-full bg-white/20 px-3.5 py-1.5 text-sm font-semibold backdrop-blur">Grade {Math.round(check.readingGrade)} reading</span>}
          <span className="flex-1" />
          {canSpeak() && (
            <button type="button" onClick={speech.speaking ? speech.stop : speech.start} aria-pressed={speech.speaking}
              className="btn min-h-11 bg-white px-5 text-ink hover:bg-lime">
              <SpeakerIcon /> {speech.speaking ? "Stop" : "Read it to me"}
            </button>
          )}
          <Link to="/help" className="btn min-h-11 bg-ink px-5 text-white hover:bg-sky-900">
            <AlertIcon className="text-lime" /> When to get help
            <span className="rounded-full bg-lime px-2 text-sm text-ink">{record.warnings.filter((w) => w.action !== "call_doctor").length}</span>
          </Link>
        </div>
        {partial && (
          <p className="mt-2.5 max-w-2xl font-body text-white/95">
            {fallbacks.length > 0
              ? `${fallbacks.map((f) => `“${f.title}”`).join(" and ")} ${fallbacks.length > 1 ? "are" : "is"} shown exactly as written.`
              : check.issues.some((i) => i.type === "review_skipped")
                ? "The second safety review couldn’t run, so check anything that seems unclear with your care team."
                : "Some lines didn’t pass the safety check."}
          </p>
        )}
      </div>

      {/* Wide: a two-column card dashboard. Narrow: one column in reading order. */}
      <div className="flex flex-col gap-4 @5xl:grid @5xl:grid-cols-2 @5xl:items-start">
        {[LEFT, RIGHT].map((col, i) => (
          <div key={i} className="contents @5xl:flex @5xl:flex-col @5xl:gap-4">
            {blocks.filter((b) => col.includes(keyOf(b))).map((b) =>
              b.kind === "section" ? (
                <SectionBlock key={b.section.key} section={b.section} speakingId={speakingId} word={speech.pos?.word ?? null} voiceId={voiceId}
                  className={ORDER_CLS[b.section.key]} />
              ) : (
                <FallbackBlock key={b.fallback.key} fallback={b.fallback} speakingId={speakingId} className={ORDER_CLS[b.fallback.key]} />
              ),
            )}
            {i === 0 && record.questionsForDoctor.length > 0 && (
              <section data-reveal aria-labelledby="q-h" className="card order-last space-y-3 p-4 @lg:p-5">
                <CardHead id="q-h" theme="questions" title="Questions for your doctor" sub="Bring these to your next visit" />
                <ol className="space-y-2">
                  {record.questionsForDoctor.map((q, n) => (
                    <li key={q} className={`${ROW} flex items-center gap-3 bg-paper`}>
                      <span className="bubble h-8 w-8 bg-ink text-sm font-bold text-lime">{n + 1}</span>
                      <span className="font-medium">{q}</span>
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

/** Card heading: coloured icon tile, title, a count, and an optional link on the right. */
function CardHead({ id, theme, title, sub, count, action }: { id: string; theme: keyof typeof THEME; title: string; sub?: string; count?: number; action?: ReactNode }) {
  const { icon: I, tile } = THEME[theme];
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tile}`}><I /></span>
      <div className="min-w-0 flex-1">
        <h2 id={id} className="h-display text-xl">
          {title}
          {count !== undefined && <span className="ml-2 inline-block rounded-full bg-sky-100 px-2 align-middle text-sm font-semibold text-sky-900">{count}</span>}
        </h2>
        {sub && <p className="text-sm text-ink/75">{sub}</p>}
      </div>
      {action && <div className="w-full pl-[3.25rem] @lg:w-auto @lg:pl-0">{action}</div>}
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

const LINK = "text-sm font-semibold text-sky-700 underline underline-offset-4 hover:text-sky-900";

function SectionBlock({ section, speakingId, word, voiceId, className = "" }: { section: Section; speakingId: string | null; word: [number, number] | null; voiceId: string | null; className?: string }) {
  const { record } = useStore();
  const isVisits = section.key === "followups";
  const dates = useFollowUpDates(isVisits);
  const action =
    section.key === "meds" ? <Link to="/medicines" className={LINK}>Compare with your record</Link>
    : isVisits ? (
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {dates.size > 0 && (
          <a href={api.calendarUrl()} download className={`inline-flex items-center gap-1 ${LINK}`}><CalendarIcon /> Add all</a>
        )}
        <Link to="/home" className={LINK}>Your schedule</Link>
      </span>
    ) : undefined;
  const sub = { stay: "In plain words", meds: "What each one is for", home: "Your daily routine", followups: "Who to see and when" }[section.key];

  const row = (b: Bullet, i: number) => {
    const live = { speaking: speakingId === b.id, voice: voiceId === b.id };
    const w = speakingId === b.id ? word : null;
    if (section.key === "meds") return <MedRow key={b.id} bullet={b} word={w} {...live} med={matchMed(b, record?.meds ?? [])} />;
    if (section.key === "home") return <TipRow key={b.id} bullet={b} word={w} {...live} />;
    if (isVisits) {
      const fu = matchFollowUp(b, i, record?.followUps ?? []);
      return <VisitRow key={b.id} bullet={b} word={w} {...live} fu={fu} visit={dates.get(b.id) ?? (fu ? dates.get(fu.id) : undefined)} />;
    }
    return <PlainRow key={b.id} bullet={b} word={w} {...live} />;
  };

  return (
    <section data-reveal aria-labelledby={`${section.key}-h`} className={`card space-y-3 p-4 @lg:p-5 @5xl:order-none ${className}`}>
      <CardHead id={`${section.key}-h`} theme={section.key} title={section.title} sub={sub} count={section.bullets.length > 1 ? section.bullets.length : undefined} action={action} />
      <ul className={section.key === "home" ? "grid gap-2 @xl:grid-cols-2" : "space-y-2"}>
        {section.bullets.map(row)}
      </ul>
    </section>
  );
}

const matchMed = (b: Bullet, meds: Med[]) =>
  meds.find((m) => b.text.toLowerCase().includes(m.generic.toLowerCase())) ?? meds.find((m) => overlaps(m.sources, expandAll(b.sources)));
const matchFollowUp = (b: Bullet, i: number, fus: FollowUp[]) =>
  fus.find((f) => f.id === b.id) ?? fus.find((f) => overlaps(f.sources, expandAll(b.sources.filter((x) => x.startsWith("p"))))) ?? fus[i];

type RowProps = { bullet: Bullet; speaking: boolean; voice: boolean; word: [number, number] | null };

/** A row: content on the left, a small source button on the right, the source opening underneath. */
function Row({ bullet, speaking, voice, rest, children, label, corner = false }: { bullet: Bullet; speaking: boolean; voice: boolean; rest: string; children: ReactNode; label?: string; corner?: boolean }) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  const btn = bullet.sources.length > 0 && <SourceButton open={open} onClick={() => setOpen(!open)} controls={panel} label={label} />;
  return (
    <Glow as="li" sources={bullet.sources} active={speaking || voice} className={`${ROW} ${corner ? "relative" : ""}`} rest={rest}>
      {corner ? (
        <div className="[overflow-wrap:anywhere]" aria-current={speaking || voice ? "true" : undefined}>
          {btn && <span className="absolute right-1.5 top-1.5">{btn}</span>}
          {children}
        </div>
      ) : (
        <div className="flex items-start gap-3" aria-current={speaking || voice ? "true" : undefined}>
          <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">{children}</div>
          {btn && <span className="-my-1.5 -mr-1.5">{btn}</span>}
        </div>
      )}
      {open && <SourcePanel id={panel} ids={bullet.sources} />}
    </Glow>
  );
}

function PlainRow({ bullet, word, ...p }: RowProps) {
  return (
    <Row bullet={bullet} rest="bg-sky-100/70" {...p}>
      <p className="font-body leading-relaxed"><SpokenText text={bullet.text} word={word} /></p>
    </Row>
  );
}

/** Medicine: name + dose as a heading with its status; the rest of the sentence underneath. Conflicts turn lime. */
function MedRow({ bullet, word, med, ...p }: RowProps & { med?: Med }) {
  const m = /^([^:]{2,60}):\s*/.exec(bullet.text);
  const stopped = med?.status === "stopped" || /^stop\b/i.test(bullet.text);
  const conflict = !!med?.conflict;
  const name = m ? m[1] : med ? `${med.generic.charAt(0).toUpperCase()}${med.generic.slice(1)} ${med.dose}`.trim() : null;
  // "Carvedilol 12.5 mg two times a day…" → the heading already says "Carvedilol 12.5 mg".
  const lead = !m && name && bullet.text.toLowerCase().startsWith(name.toLowerCase()) ? name.length : 0;
  const from = m ? m[0].length : lead ? lead + (bullet.text[lead] === " " ? 1 : 0) : 0;
  return (
    <Row bullet={bullet} rest={conflict ? "border-[1.5px] border-ink bg-lime" : "bg-paper"} label={name ? `Where does ${name} come from?` : undefined} {...p}>
      <div className="flex items-start gap-3">
        <span className={`bubble h-9 w-9 bg-white ${conflict ? "text-ink" : stopped ? "text-ink/60" : "text-sky-700"}`}>
          {conflict ? <AlertIcon /> : stopped ? <StopIcon /> : <PillIcon />}
        </span>
        <div className="min-w-0 flex-1">
          {name && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className={`font-semibold ${stopped ? "line-through decoration-2" : ""}`}>{name}</span>
              {conflict ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-ink px-2.5 py-0.5 text-xs font-semibold text-lime"><AlertIcon /> Check dose</span>
              ) : med ? <span className="min-w-0 max-w-full [&>span]:whitespace-normal"><StatusTag status={med.status} /></span> : null}
            </p>
          )}
          <p className={`font-body leading-snug ${name ? "mt-0.5 text-[0.9375rem] text-ink/80" : ""}`}>
            <SpokenText text={bullet.text} word={word} from={from} />
          </p>
        </div>
      </div>
    </Row>
  );
}

/** Home-care tip: a small tile with an icon picked from what the tip is about. */
function TipRow({ bullet, word, ...p }: RowProps) {
  const I = tipIcon(bullet.text);
  return (
    <Row bullet={bullet} rest="bg-paper" corner {...p}>
      <span className="bubble mb-2 h-9 w-9 bg-sky-100 text-sky-700"><I /></span>
      <p className="font-body text-[0.9375rem] leading-snug"><SpokenText text={bullet.text} word={word} /></p>
    </Row>
  );
}

/** Follow-up visit: a date block, who to see, the instruction, and calendar links when the server knows the date. */
function VisitRow({ bullet, word, fu, visit, ...p }: RowProps & { fu?: FollowUp; visit?: DatedFollowUp }) {
  const label = visit && dateLabel(visit);
  const iso = visit?.date ?? fu?.dueDate;
  const d = iso ? new Date(iso + "T12:00:00") : null;
  const w = /^(within|in|by)\s+(.*)$/i.exec(fu?.when ?? "");
  const top = d ? d.toLocaleDateString([], { month: "short" }) : w ? w[1] : "When";
  const short = (w ? w[2] : fu?.when ?? "Soon").replace(/\bweeks?\b/i, "wk").replace(/\bdays?\b/i, "d").replace(/\bmonths?\b/i, "mo");
  return (
    <Row bullet={bullet} rest="bg-paper" {...p}>
      <div className="flex items-start gap-3">
        <span className="w-14 shrink-0 overflow-hidden rounded-xl bg-white text-center ring-1 ring-sky-100" aria-hidden="true">
          <span className="block bg-lime py-0.5 text-[0.6875rem] font-bold uppercase tracking-wide">{top}</span>
          <span className="block py-1 text-lg font-bold leading-tight">{d ? d.getDate() : <span className="text-base">{short}</span>}</span>
        </span>
        <div className="min-w-0 flex-1">
          {fu?.who && <p className="font-semibold">{fu.who}</p>}
          <p className={`font-body leading-snug ${fu?.who ? "mt-0.5 text-[0.9375rem] text-ink/80" : ""}`}><SpokenText text={bullet.text} word={word} /></p>
          {visit && label && (
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className="font-semibold text-sky-900" title={label.hint}>{label.text}</span>
              <a href={api.calendarUrl(visit.id)} download className={LINK}
                aria-label={`Add ${visit.who || "this visit"} to your calendar, ${label.text}`}>Add to calendar</a>
              {visit.kind !== "exact" && <span className="w-full text-ink/75">{label.hint}</span>}
            </p>
          )}
        </div>
      </div>
    </Row>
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

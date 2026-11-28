import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { PageHeader } from "../components/Layout";
import { Glow } from "../components/Glow";
import { SourceToggle } from "../components/Sources";
import { SpokenText, canSpeak, useReadAloud } from "../components/Speak";
import { AlertIcon, CheckIcon, SpeakerIcon } from "../components/icons";
import { ART } from "../lib/art";
import type { Bullet, Fallback, Section, SectionKey } from "../types";

const ORDER: SectionKey[] = ["stay", "meds", "home", "followups"];
export const fmtDate = (iso?: string) =>
  iso ? new Date(iso + "T12:00:00").toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }) : undefined;

type Block = { kind: "section"; section: Section } | { kind: "fallback"; fallback: Fallback };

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
    <div>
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

      <div className="grid gap-x-8 gap-y-10 @5xl:grid-cols-2">
        {blocks.map((b) =>
          b.kind === "section" ? (
            <SectionBlock key={b.section.key} section={b.section} speakingId={speakingId} word={speech.pos?.word ?? null} voiceId={voiceId} />
          ) : (
            <FallbackBlock key={b.fallback.key} fallback={b.fallback} speakingId={speakingId} />
          ),
        )}

        {record.questionsForDoctor.length > 0 && (
          <details className="card group @5xl:col-span-2">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3">
              <h2 className="h-display text-3xl @3xl:text-4xl">Questions for your doctor</h2>
              <span className="rounded-full bg-sky-100 px-3 py-1 font-semibold text-sky-900">{record.questionsForDoctor.length} <span className="group-open:hidden">· Show</span><span className="hidden group-open:inline">· Hide</span></span>
            </summary>
            <ol className="mt-4 list-decimal space-y-2 pl-8 font-body text-lg">
              {record.questionsForDoctor.map((q) => <li key={q}>{q}</li>)}
            </ol>
          </details>
        )}
      </div>
    </div>
  );
}

function SectionBlock({ section, speakingId, word, voiceId }: { section: Section; speakingId: string | null; word: [number, number] | null; voiceId: string | null }) {
  return (
    <section aria-labelledby={`${section.key}-h`}>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <h2 id={`${section.key}-h`} className="h-display text-3xl @3xl:text-4xl">{section.title}</h2>
        {section.key === "meds" && <Link to="/medicines" className="font-semibold text-sky-700 underline underline-offset-4">Compare with your hospital record</Link>}
        {section.key === "followups" && <Link to="/home" className="font-semibold text-sky-700 underline underline-offset-4">Your schedule</Link>}
      </div>
      <ul className="card divide-y divide-sky-100 py-2">
        {section.bullets.map((b) => (
          <BulletRow key={b.id} bullet={b} speaking={speakingId === b.id} word={speakingId === b.id ? word : null} voice={voiceId === b.id} />
        ))}
      </ul>
    </section>
  );
}

function BulletRow({ bullet, speaking, word, voice }: { bullet: Bullet; speaking: boolean; word: [number, number] | null; voice: boolean }) {
  return (
    <Glow as="li" sources={bullet.sources} active={speaking || voice} className="-mx-2 rounded-2xl px-2 py-3">
      <p className="font-body text-lg leading-relaxed" aria-current={speaking || voice ? "true" : undefined}>
        <SpokenText text={bullet.text} word={word} />
      </p>
      <SourceToggle ids={bullet.sources} />
    </Glow>
  );
}

function FallbackBlock({ fallback, speakingId }: { fallback: Fallback; speakingId: string | null }) {
  return (
    <section aria-labelledby={`${fallback.key}-h`}>
      <h2 id={`${fallback.key}-h`} className="h-display mb-3 text-3xl @3xl:text-4xl">{fallback.title}</h2>
      <div className="card border-2 border-ink">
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

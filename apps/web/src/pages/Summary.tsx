import { useMemo } from "react";
import { useScrollReveal } from "../lib/reveal";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { PageHeader } from "../components/Layout";
import { Glow } from "../components/Glow";
import { SourceToggle } from "../components/Sources";
import { SpokenText, canSpeak, useReadAloud } from "../components/Speak";
import { AlertIcon, CheckIcon, PhoneIcon, SpeakerIcon } from "../components/icons";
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

      <div className="mb-8 flex flex-wrap items-center gap-3">
        {partial ? (
          <p className="inline-flex items-start gap-2 rounded-2xl border border-ink bg-lime px-4 py-3 font-body">
            <AlertIcon className="mt-0.5 shrink-0" />
            <span>
              <strong>Partly checked.</strong>{" "}
              {fallbacks.length > 0
                ? `${fallbacks.map((f) => `“${f.title}”`).join(" and ")} couldn’t be simplified safely, so ${fallbacks.length > 1 ? "they are" : "it is"} shown exactly as written.`
                : "Some bullets didn’t pass the safety check."}
            </span>
          </p>
        ) : (
          <p className="inline-flex items-center gap-2 rounded-full bg-sky-100 px-4 py-2 font-semibold text-sky-900">
            <CheckIcon /> Every bullet checked against your papers
          </p>
        )}
        {check.readingGrade > 0 && <span className="rounded-full border border-sky-300 px-4 py-2 font-semibold">Reading level: grade {Math.round(check.readingGrade)}</span>}
        {canSpeak() && (
          <button type="button" onClick={speech.speaking ? speech.stop : speech.start} aria-pressed={speech.speaking}
            className={speech.speaking ? "btn-primary" : "btn-sky"}>
            <SpeakerIcon /> {speech.speaking ? "Stop" : "Read aloud"}
          </button>
        )}
      </div>

      <Link to="/help" className="mb-10 flex flex-wrap items-center gap-4 rounded-[1.5rem] bg-ink p-5 text-white hover:bg-sky-900">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-lime text-ink"><AlertIcon /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-xl font-semibold">When to get help</span>
          <span className="block font-body text-white/90">{record.warnings.filter((w) => w.action !== "call_doctor").length} signs that mean call 911 or go to the ER</span>
        </span>
        <span className="btn bg-lime text-ink"><PhoneIcon /> See them</span>
      </Link>

      <div className="space-y-10">
        {blocks.map((b) =>
          b.kind === "section" ? (
            <SectionBlock key={b.section.key} section={b.section} speakingId={speakingId} word={speech.pos?.word ?? null} voiceId={voiceId} />
          ) : (
            <FallbackBlock key={b.fallback.key} fallback={b.fallback} speakingId={speakingId} />
          ),
        )}

        {record.questionsForDoctor.length > 0 && (
          <section data-reveal aria-labelledby="q-h">
            <h2 id="q-h" className="h-display mb-3 text-3xl @3xl:text-4xl">Questions for your doctor</h2>
            <ol className="card list-decimal space-y-2 pl-10 font-body text-lg">
              {record.questionsForDoctor.map((q) => <li key={q}>{q}</li>)}
            </ol>
          </section>
        )}
      </div>
    </div>
  );
}

function SectionBlock({ section, speakingId, word, voiceId }: { section: Section; speakingId: string | null; word: [number, number] | null; voiceId: string | null }) {
  return (
    <section data-reveal aria-labelledby={`${section.key}-h`}>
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
    <section data-reveal aria-labelledby={`${fallback.key}-h`}>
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

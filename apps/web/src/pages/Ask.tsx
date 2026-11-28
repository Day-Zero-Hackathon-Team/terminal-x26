import { useStore } from "../store";
import { PageHeader } from "../components/Layout";
import { AskBar } from "../components/AskBar";
import { OriginalSheet } from "../components/OriginalSheet";
import { SourceChips } from "../components/Sources";
import { ReadAloud } from "../components/Speak";
import { StreamText, isFresh } from "../components/StreamText";
import { AlertIcon, MicIcon } from "../components/icons";

/** The question, the answer, and the papers with the source line glowing. */
export function Ask() {
  const { lastAsk, voice } = useStore();
  // Show whichever is newer: a typed question or the latest VoiceOS question.
  const v = voice.find((e) => e.question);
  const typed = lastAsk && (!v || lastAsk.at >= v.at) ? lastAsk : null;
  const question = typed?.question ?? v?.question;
  const pending = !!typed?.pending;
  const answer = typed ? typed.result?.answer : v?.answer;
  const sources = (typed ? typed.result?.sources : v?.sources) ?? [];
  const answered = typed ? typed.result?.answered ?? true : sources.length > 0;
  const fresh = isFresh(typed ? typed.at : v?.at);

  return (
    <div>
      <PageHeader title="Ask your papers">
        <p className="mt-3 font-body text-xl text-ink/75">Type here, or just ask VoiceOS. Answers only come from your papers.</p>
      </PageHeader>
      <div className="mb-8"><AskBar autoFocus={!question} /></div>

      {question && (
        <section aria-live="polite" aria-label="Answer" className="card mb-8 space-y-4">
          <p className="flex items-start gap-3">
            <span className="mt-1 grid h-9 w-9 shrink-0 place-items-center rounded-full bg-ink text-lime"><MicIcon /></span>
            <span className="h-display text-3xl italic leading-tight @3xl:text-4xl">“{question}”</span>
          </p>
          {pending ? (
            <p role="status" className="ai-shimmer-text font-body text-xl">Checking your papers…</p>
          ) : (
            <div key={question} className="space-y-4">
              <p className="font-body text-xl leading-relaxed">{answer && <StreamText text={answer} animate={fresh} />}</p>
              {!answered || sources.length === 0 ? (
                <p className="inline-flex items-center gap-2 rounded-full border border-ink bg-lime px-4 py-2 font-semibold motion-safe:animate-fadeup [animation-delay:.7s]">
                  <AlertIcon /> Your papers don’t say this. Please ask your care team.
                </p>
              ) : (
                <div className="motion-safe:animate-fadeup [animation-delay:.7s]"><SourceChips ids={sources} /></div>
              )}
              {answer && <div className="motion-safe:animate-fadeup [animation-delay:.8s]"><ReadAloud text={answer} label="Hear the answer" /></div>}
            </div>
          )}
        </section>
      )}

      <OriginalSheet variant="page" />
    </div>
  );
}

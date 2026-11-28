import { useStore } from "../store";
import { PageHeader } from "../components/Layout";
import { AskBar } from "../components/AskBar";
import { SourceChips } from "../components/Sources";
import { ReadAloud } from "../components/Speak";
import { StreamText, isFresh } from "../components/StreamText";
import { AlertIcon, DocIcon, MicIcon } from "../components/icons";
import { isLine, linesFor } from "../lib/sources";
import type { Line, SourceId } from "../types";

const TRY = ["Can I take a bath?", "What’s furosemide for?", "What’s due tonight?", "When should I call 911?"];

/** Ask: the question, the answer, and only the lines of your papers it came from. The full papers live in the Papers panel. */
export function Ask() {
  const { lastAsk, voice, ask } = useStore();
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
    <div className="max-w-3xl">
      <PageHeader title="Ask your papers">
        <p className="mt-1 text-ink/75">Type a question, or just ask VoiceOS. Answers only come from your papers.</p>
      </PageHeader>
      <AskBar autoFocus={!question} />

      {!question && (
        <div className="mt-4 flex flex-wrap gap-2" aria-label="Example questions">
          {TRY.map((t) => (
            <button key={t} type="button" onClick={() => ask(t)}
              className="rounded-full bg-white px-4 py-2 text-ink/80 ring-1 ring-sky-100 transition-colors hover:bg-sky-100 hover:text-ink">
              “{t}”
            </button>
          ))}
        </div>
      )}

      {question && (
        <section aria-live="polite" aria-label="Answer" className="card mt-4 space-y-3 p-5">
          <p className="flex items-start gap-3">
            <span className="bubble h-9 w-9 bg-ink text-lime"><MicIcon /></span>
            <span className="pt-1 text-xl font-semibold leading-snug">“{question}”</span>
          </p>
          {pending ? (
            <p role="status" className="ai-shimmer-text font-body text-lg">Checking your papers…</p>
          ) : (
            <div key={question} className="space-y-3">
              {answered && sources.length > 0 && <p className="font-body text-lg leading-relaxed">{answer && <StreamText text={answer} animate={fresh} />}</p>}
              {/* Not covered: one clear badge, not the same sentence twice. */}
              {!answered || sources.length === 0 ? (
                <p className="inline-flex items-center gap-2 rounded-2xl border border-ink bg-lime px-4 py-2 font-semibold">
                  <AlertIcon className="shrink-0" /> Your papers don’t say this. Please ask your care team.
                </p>
              ) : (
                <>
                  <Excerpt ids={sources} />
                  {sources.some((x) => !isLine(x)) && (
                    <div className="motion-safe:animate-fadeup [animation-delay:.7s]"><SourceChips ids={sources.filter((x) => !isLine(x))} /></div>
                  )}
                </>
              )}
              {answer && <div className="motion-safe:animate-fadeup [animation-delay:.8s]"><ReadAloud text={answer} label="Hear the answer" /></div>}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

/** The cited lines (glowing) with one line either side for context; everything else is one click away. */
function Excerpt({ ids }: { ids: SourceId[] }) {
  const { record, dispatch, showSources } = useStore();
  if (!record) return null;
  const cited = new Set(linesFor(ids, record.lines).map((l) => l.id));
  if (!cited.size) return null;
  const idx = record.lines.flatMap((l, i) => (cited.has(l.id) ? [i - 1, i, i + 1] : []));
  const keep = [...new Set(idx)].filter((i) => i >= 0 && i < record.lines.length).sort((a, b) => a - b);
  const rows: (Line | "gap")[] = [];
  keep.forEach((i, k) => {
    if (k > 0 && i !== keep[k - 1] + 1) rows.push("gap");
    rows.push(record.lines[i]);
  });
  return (
    <div className="rounded-2xl bg-paper p-3 motion-safe:animate-fadeup [animation-delay:.6s]">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-2">
        <p className="label">From your papers</p>
        <button type="button" onClick={() => { showSources(ids); dispatch({ type: "sheet", open: true }); }}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-sky-700 underline underline-offset-4 hover:text-sky-900">
          <DocIcon /> See all your papers
        </button>
      </div>
      <ol>
        {rows.map((r, k) =>
          r === "gap" ? (
            <li key={`gap-${k}`} aria-hidden="true" className="px-2 text-ink/40">…</li>
          ) : (
            <li key={r.id} className={`flex gap-3 rounded-xl border-2 px-2 py-1.5 leading-relaxed ${cited.has(r.id) ? "border-sky-700 bg-lime font-semibold" : "border-transparent text-ink/70"}`}>
              <span className="w-12 shrink-0 text-right text-sm font-medium text-ink/60">p{r.page} · {r.n}</span>
              <span className="min-w-0 [overflow-wrap:anywhere]">{r.text}</span>
            </li>
          ),
        )}
      </ol>
    </div>
  );
}

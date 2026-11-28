import { useState } from "react";
import { useStore } from "../store";
import { SourceChips } from "./Sources";
import { StreamText, isFresh } from "./StreamText";
import { ReadAloud } from "./Speak";
import { AlertIcon, ChevronIcon, MicIcon, VoiceOSMark } from "./icons";
import type { VoiceEvent } from "../types";

const TRY = ["Why was I in the hospital?", "What medicines am I on now?", "What's furosemide for?", "What's due tonight?", "I gained 3 pounds today. Is that bad?"];

const toolLabel: Record<string, string> = {
  get_discharge_overview: "Overview",
  list_medications: "Medicines",
  explain_medication: "Medicine",
  whats_due: "Schedule",
  explain_term: "Word meaning",
  check_symptom: "Symptom check",
  ask_discharge_papers: "Your papers",
  log_dose: "Dose logged",
  read_summary: "Read aloud",
};

/** Desktop: the always-visible right column. */
export function VoiceRail() {
  const { voice } = useStore();
  return (
    <aside aria-label="Voice" className="flex h-full flex-col gap-4 overflow-y-auto border-l border-sky-100 bg-paper p-5">
      <RailHeader />
      <Announcer />
      {voice.length === 0 ? <TrySaying /> : (
        <ol className="space-y-3">
          {voice.map((v, i) => <li key={v.id}><VoiceCard v={v} latest={i === 0} /></li>)}
        </ol>
      )}
    </aside>
  );
}

/** Phone: a bottom sheet with the latest answer; tap to see them all. */
export function VoiceSheet() {
  const { voice } = useStore();
  const [open, setOpen] = useState(false);
  const latest = voice[0];
  return (
    <section aria-label="Voice" className="fixed inset-x-0 bottom-0 z-30 rounded-t-3xl border-t border-sky-100 bg-paper shadow-lift lg:hidden">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}
        className="flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left">
        <span className="mx-auto block h-1.5 w-10 rounded-full bg-sky-300 absolute left-1/2 top-1.5 -translate-x-1/2" aria-hidden="true" />
        <RailHeader compact />
        <ChevronIcon className={`ml-auto shrink-0 transition-transform ${open ? "rotate-90" : "-rotate-90"}`} />
      </button>
      <Announcer />
      {!open && latest && (
        <p className="truncate px-5 pb-4 font-body text-base"><span className="font-semibold">“{latest.question}”</span> {latest.answer}</p>
      )}
      {open && (
        <div className="max-h-[65vh] space-y-3 overflow-y-auto px-4 pb-6">
          {voice.length === 0 ? <TrySaying /> : voice.map((v, i) => <VoiceCard key={v.id} v={v} latest={i === 0} />)}
        </div>
      )}
    </section>
  );
}

function RailHeader({ compact = false }: { compact?: boolean }) {
  const { live, demo } = useStore();
  const listening = demo || live;
  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 ${compact ? "flex-1" : "w-full"}`}>
      <h2 className={`h-display ${compact ? "text-2xl" : "text-3xl"}`}>Voice</h2>
      <span className={`inline-flex items-center gap-2 whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ${listening ? "bg-ink text-white" : "border border-sky-300 bg-white text-ink/75"}`}>
        <Wave active={listening} />
        {listening ? <>Listening through <VoiceOSMark className="text-sm" /></> : <><VoiceOSMark className="text-sm" /> not connected</>}
      </span>
    </div>
  );
}

/** Screen readers hear each new answer as it arrives. */
function Announcer() {
  const { voice } = useStore();
  return <p className="sr-only" aria-live="polite">{voice[0] ? `New answer: ${voice[0].answer}` : ""}</p>;
}

function TrySaying() {
  return (
    <div>
      <p className="label mb-2">Try saying</p>
      <ul className="space-y-2">
        {TRY.map((t) => <li key={t} className="font-body text-lg text-ink/75">“{t}”</li>)}
      </ul>
    </div>
  );
}

function VoiceCard({ v, latest }: { v: VoiceEvent; latest: boolean }) {
  // No source = the papers don't cover it: show that plainly (never a guessed answer).
  const notCovered = v.sources.length === 0 && v.tool !== "log_dose";
  const fresh = latest && isFresh(v.at);
  return (
    <article className={`rounded-3xl border bg-white p-4 shadow-glass transition-colors duration-300 ${fresh ? "motion-safe:animate-arrive" : "motion-safe:animate-slidein"} ${latest ? "border-sky-700 ring-2 ring-sky-700/20" : "border-white"}`}>
      {v.question && (
        <p className="flex items-start gap-2">
          <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-lime"><MicIcon /></span>
          <span className="h-display text-xl italic leading-snug">“{v.question}”</span>
        </p>
      )}
      <p className="mt-2 font-body text-base leading-relaxed"><StreamText text={v.answer} animate={fresh} /></p>
      {notCovered ? (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-ink bg-lime px-3 py-1 text-sm font-semibold motion-safe:animate-fadeup [animation-delay:.6s]">
          <AlertIcon /> Not in your papers · ask your care team
        </p>
      ) : (
        <div className="mt-3 motion-safe:animate-fadeup [animation-delay:.6s]"><SourceChips ids={v.sources} /></div>
      )}
      <div className="mt-2 flex items-center justify-between text-sm text-ink/75">
        <span>{toolLabel[v.tool] ?? v.tool} · {new Date(v.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
        <ReadAloud text={v.answer} label="Hear it" />
      </div>
    </article>
  );
}

function Wave({ active }: { active: boolean }) {
  return (
    <span className="flex h-4 items-center gap-0.5" aria-hidden="true">
      {[6, 12, 8, 14, 7].map((h, i) => (
        <span key={i} className={`w-0.5 rounded-full ${active ? "bg-lime motion-safe:animate-pulse" : "bg-ink/50"}`}
          style={{ height: h, animationDelay: `${i * 120}ms` }} />
      ))}
    </span>
  );
}

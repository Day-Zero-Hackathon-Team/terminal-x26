import { useState } from "react";
import { useStore } from "../store";
import { isLine, linesLabel } from "../lib/sources";
import { SourceChips } from "./Sources";
import { StreamText, isFresh } from "./StreamText";
import { ReadAloud } from "./Speak";
import { AlertIcon, ChevronIcon, DocIcon, MicIcon, VoiceOSMark } from "./icons";
import type { VoiceEvent } from "../types";
import { ART } from "../lib/art";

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
        className="relative flex min-h-14 w-full items-center gap-3 px-5 py-3 text-left">
        <span className="absolute left-1/2 top-1.5 block h-1.5 w-10 -translate-x-1/2 rounded-full bg-sky-300" aria-hidden="true" />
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

/** Figma Ask screen: Ink listening pill with lime bars. */
function RailHeader({ compact = false }: { compact?: boolean }) {
  const { live, demo } = useStore();
  const listening = demo || live;
  return (
    <div className={`flex min-w-0 flex-wrap items-center justify-between gap-2 ${compact ? "flex-1" : "w-full"}`}>
      <h2 className="h-display text-xl">Voice</h2>
      {/* Compact (phone bar): "Listening through" is for screen readers only, so the pill fits at Larger text sizes. */}
      <span className={`inline-flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-full px-3 py-1.5 text-sm font-medium ${listening ? "bg-ink text-white" : "bg-white text-ink/75 ring-1 ring-sky-100"}`}>
        <Wave active={listening} />
        {listening ? (
          <><span className={compact ? "sr-only" : undefined}>Listening through</span> <VoiceOSMark className="text-sm" /></>
        ) : (
          <><VoiceOSMark className="text-sm" /> not connected</>
        )}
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
    <div className="card overflow-hidden p-0">
      <img src={ART.orbit} alt="" aria-hidden="true" className="aspect-[16/10] w-full object-cover" />
      <div className="p-5">
      <p className="mb-3 flex items-center gap-1.5 font-semibold">Try saying to <VoiceOSMark className="text-base" /></p>
      <ul className="space-y-2">
        {TRY.map((t) => <li key={t} className="rounded-xl bg-paper px-3 py-2 text-ink/80">“{t}”</li>)}
      </ul>
      </div>
    </div>
  );
}

/** Figma "Voice answer" widget: mic bubble, answer, lime "From your papers" box, Read aloud + Show the line. */
function VoiceCard({ v, latest }: { v: VoiceEvent; latest: boolean }) {
  const { showSources } = useStore();
  const lineIds = v.sources.filter(isLine);
  const other = v.sources.filter((id) => !isLine(id));
  // No source = the papers don't cover it: show that plainly (never a guessed answer).
  const notCovered = v.sources.length === 0 && v.tool !== "log_dose";
  const fresh = latest && isFresh(v.at);
  return (
    <article className={`card space-y-3.5 p-5 ${fresh ? "motion-safe:animate-arrive" : "motion-safe:animate-slidein"} ${latest ? "border-sky-700 ring-1 ring-sky-700" : ""}`}>
      {v.question && (
        <p className="flex items-start gap-2.5">
          <span className="bubble h-9 w-9 bg-ink text-white"><MicIcon /></span>
          <span className="pt-1 text-lg font-semibold leading-snug">“{v.question}”</span>
        </p>
      )}
      <p className="font-body text-lg leading-relaxed"><StreamText text={v.answer} animate={fresh} /></p>
      {notCovered && (
        <p className="inline-flex items-center gap-1.5 rounded-full border border-ink bg-lime px-3 py-1 text-sm font-semibold motion-safe:animate-fadeup [animation-delay:.6s]">
          <AlertIcon /> Not in your papers · ask your care team
        </p>
      )}
      {lineIds.length > 0 && (
        <div className="flex items-center gap-2.5 rounded-2xl bg-lime px-3.5 py-2.5 motion-safe:animate-fadeup [animation-delay:.6s]">
          <DocIcon className="shrink-0" />
          <span className="leading-tight">
            <span className="block text-sm font-semibold">From your papers</span>
            <span className="block text-sm text-ink/75">{linesLabel(lineIds)}</span>
          </span>
        </div>
      )}
      {other.length > 0 && <div className="motion-safe:animate-fadeup [animation-delay:.6s]"><SourceChips ids={other} /></div>}
      <div className="flex flex-wrap items-center gap-2.5">
        <ReadAloud text={v.answer} label="Read aloud"
          className="btn min-h-11 border border-sky-300 bg-white px-4 text-sm text-ink hover:bg-sky-100" />
        {lineIds.length > 0 && (
          <button type="button" onClick={() => showSources(lineIds)} className="btn-primary min-h-11 px-4 text-sm">
            Show the line
          </button>
        )}
      </div>
      <p className="text-sm text-ink/75">{toolLabel[v.tool] ?? v.tool} · {new Date(v.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</p>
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

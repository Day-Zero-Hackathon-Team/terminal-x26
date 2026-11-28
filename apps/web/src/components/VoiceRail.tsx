import { useStore } from "../store";
import { isLine, linesLabel } from "../lib/sources";
import { SourceChips } from "./Sources";
import { ReadAloud } from "./Speak";
import { DocIcon, MicIcon, VoiceOSMark } from "./icons";
import type { VoiceEvent } from "../types";

const TRY = ["What medicines am I on now?", "What's furosemide for?", "What's due tonight?", "I gained 3 pounds today. Is that bad?"];

const toolLabel: Record<string, string> = {
  get_discharge_overview: "Overview",
  list_medications: "Medicines",
  explain_medication: "Medicine",
  whats_due: "Schedule",
  explain_term: "Word meaning",
  check_symptom: "Symptom check",
  ask_discharge_papers: "Your papers",
  log_dose: "Dose logged",
};

export function VoiceRail() {
  const { voice, ws, offline, demo } = useStore();
  const listening = demo || (ws === "open" && !offline);
  const latest = voice[0];
  return (
    // Figma 01 Showcase: glass widgets on the Mist → Sky gradient.
    <aside aria-label="Voice" className="bg-sky-gradient flex h-full flex-col gap-4 overflow-y-auto p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="h-display text-3xl">Voice</h2>
        {/* Figma Ask screen: Ink pill, lime bars. */}
        <span className={`inline-flex max-w-full flex-wrap items-center gap-x-2 rounded-full px-3 py-1.5 text-sm font-medium ${listening ? "bg-ink text-white" : "bg-white/70 text-ink"}`}>
          <Wave active={listening} />
          {listening ? <>Listening through <VoiceOSMark className="text-sm" /></> : <><VoiceOSMark className="text-sm" /> not connected</>}
        </span>
      </div>

      {/* Screen readers hear each new answer as it arrives. */}
      <p className="sr-only" aria-live="polite">{latest ? `New answer: ${latest.answer}` : ""}</p>

      {voice.length === 0 ? (
        <div className="glass p-5">
          <p className="label mb-3 flex items-center gap-1.5">Try saying to <VoiceOSMark className="text-base normal-case tracking-normal text-ink" /></p>
          <ul className="space-y-2">
            {TRY.map((t) => (
              <li key={t} className="h-display text-xl italic leading-snug">“{t}”</li>
            ))}
          </ul>
        </div>
      ) : (
        <ol className="space-y-3">
          {voice.map((v, i) => (
            <li key={v.id} className={`glass p-5 motion-safe:animate-slidein ${i === 0 ? "ring-2 ring-sky-700" : ""}`}>
              <VoiceAnswer v={v} />
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}

/** Figma "Voice answer" widget. */
function VoiceAnswer({ v }: { v: VoiceEvent }) {
  const { showSources } = useStore();
  const lineIds = v.sources.filter(isLine);
  const other = v.sources.filter((id) => !isLine(id));
  return (
    <div className="space-y-3.5">
      {v.question && (
        <p className="flex items-start gap-2.5">
          <span className="bubble h-9 w-9 bg-ink text-white"><MicIcon /></span>
          <span className="h-display pt-0.5 text-2xl italic leading-tight">“{v.question}”</span>
        </p>
      )}
      <p className="font-body text-lg leading-normal">{v.answer}</p>
      {lineIds.length > 0 && (
        <div className="flex items-center gap-2.5 rounded-2xl bg-lime px-3.5 py-2.5">
          <DocIcon className="shrink-0" />
          <span className="leading-tight">
            <span className="block text-sm font-semibold">From your papers</span>
            <span className="block text-sm text-ink/75">{linesLabel(lineIds)}</span>
          </span>
        </div>
      )}
      {other.length > 0 && <SourceChips ids={other} />}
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
    </div>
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

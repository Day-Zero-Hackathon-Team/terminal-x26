import { useStore } from "../store";
import { SourceChips } from "./Sources";
import { ReadAloud } from "./Speak";
import { MicIcon, VoiceOSMark } from "./icons";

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
    <aside aria-label="Voice" className="flex h-full flex-col gap-4 overflow-y-auto bg-sky-100 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="h-display text-3xl">Voice</h2>
        <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-semibold ${listening ? "bg-ink text-white" : "border border-sky-300 bg-white text-ink/75"}`}>
          <Wave active={listening} /> {listening ? <>Listening through <VoiceOSMark className="text-base" /></> : <><VoiceOSMark className="text-base" /> not connected</>}
        </span>
      </div>

      {/* Screen readers hear each new answer as it arrives. */}
      <p className="sr-only" aria-live="polite">{latest ? `New answer: ${latest.answer}` : ""}</p>

      {voice.length === 0 ? (
        <div className="rounded-3xl border border-white bg-white/70 p-5">
          <p className="label mb-3 flex items-center gap-1.5">Try saying to <VoiceOSMark className="text-base normal-case tracking-normal text-ink" /></p>
          <ul className="space-y-2">
            {TRY.map((t) => (
              <li key={t} className="h-display text-xl italic">“{t}”</li>
            ))}
          </ul>
        </div>
      ) : (
        <ol className="space-y-3">
          {voice.map((v, i) => (
            <li key={v.id} className={`rounded-3xl border bg-white p-4 shadow-glass motion-safe:animate-slidein ${i === 0 ? "border-sky-700 ring-2 ring-sky-700/20" : "border-white"}`}>
              {v.question && (
                <p className="flex items-start gap-2">
                  <span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-lime"><MicIcon /></span>
                  <span className="h-display text-xl italic leading-snug">“{v.question}”</span>
                </p>
              )}
              <p className="mt-2 font-body text-base leading-relaxed">{v.answer}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <SourceChips ids={v.sources} />
              </div>
              <div className="mt-2 flex items-center justify-between text-sm text-ink/75">
                <span>{toolLabel[v.tool] ?? v.tool} · {new Date(v.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
                <ReadAloud text={v.answer} label="Hear it" />
              </div>
            </li>
          ))}
        </ol>
      )}
    </aside>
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

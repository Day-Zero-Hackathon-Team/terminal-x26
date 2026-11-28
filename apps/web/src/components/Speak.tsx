import { useCallback, useEffect, useRef, useState } from "react";
import { SpeakerIcon } from "./icons";

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

/** One-off read aloud (browser speech: no key, works offline). */
export function ReadAloud({ text, label = "Listen", className }: { text: string; label?: string; className?: string }) {
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => { if (canSpeak()) window.speechSynthesis.cancel(); }, []);
  if (!canSpeak()) return null;
  const toggle = () => {
    window.speechSynthesis.cancel();
    if (speaking) return setSpeaking(false);
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.95;
    u.onend = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(u);
  };
  return (
    <button type="button" onClick={toggle} aria-pressed={speaking}
      className={className ?? "inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink/75 hover:bg-sky-100 hover:text-ink"}>
      <SpeakerIcon /> {speaking ? "Stop" : label}
    </button>
  );
}

export type SpeechPos = { item: number; word: [number, number] | null };

/** Reads a list of texts in order and reports the current item and word (for highlighting). */
export function useReadAloud(texts: string[]) {
  const [pos, setPos] = useState<SpeechPos | null>(null);
  const run = useRef(0);

  const stop = useCallback(() => {
    run.current++;
    if (canSpeak()) window.speechSynthesis.cancel();
    setPos(null);
  }, []);

  const start = useCallback(() => {
    if (!canSpeak()) return;
    const id = ++run.current;
    window.speechSynthesis.cancel();
    const speak = (i: number) => {
      if (id !== run.current) return;
      if (i >= texts.length) return setPos(null);
      const text = texts[i];
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 0.95;
      u.onstart = () => id === run.current && setPos({ item: i, word: null });
      u.onboundary = (e) => {
        if (id !== run.current || e.name !== "word") return;
        const end = e.charLength ? e.charIndex + e.charLength : text.slice(e.charIndex).search(/\s|$/) + e.charIndex;
        setPos({ item: i, word: [e.charIndex, end] });
      };
      u.onend = () => speak(i + 1);
      u.onerror = () => id === run.current && setPos(null);
      setPos({ item: i, word: null });
      window.speechSynthesis.speak(u);
    };
    speak(0);
  }, [texts]);

  useEffect(() => stop, [stop]);
  return { pos, start, stop, speaking: pos !== null };
}

/** Renders text with the word currently being spoken marked. */
/** `from` hides the start of the text (e.g. a medicine name already shown as a heading); word offsets stay those of the full text. */
export function SpokenText({ text: full, word, from = 0 }: { text: string; word: [number, number] | null; from?: number }) {
  const text = full.slice(from);
  if (!word || word[1] <= from) return <>{text}</>;
  const [a, b] = [Math.max(0, word[0] - from), word[1] - from];
  return (
    <>
      {text.slice(0, a)}
      <mark className="rounded bg-sky-700 px-0.5 text-white">{text.slice(a, b)}</mark>
      {text.slice(b)}
    </>
  );
}

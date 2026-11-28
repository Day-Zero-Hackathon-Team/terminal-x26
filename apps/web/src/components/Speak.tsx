import { useEffect, useState } from "react";
import { SpeakerIcon } from "./icons";

/** Read aloud with the browser's own speech (no key, works offline). */
export function ReadAloud({ text, label = "Listen", className }: { text: string; label?: string; className?: string }) {
  const [speaking, setSpeaking] = useState(false);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);
  if (!("speechSynthesis" in window)) return null;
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

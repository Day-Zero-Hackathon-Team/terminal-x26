import { useState } from "react";
import { useStore } from "../store";
import { MicIcon } from "./icons";

/** Type a question about your papers (POST /api/ask). VoiceOS questions arrive in the voice rail instead. */
export function AskBar({ autoFocus = false }: { autoFocus?: boolean }) {
  const { ask, lastAsk } = useStore();
  const [q, setQ] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim() || lastAsk?.pending) return;
    ask(q.trim());
    setQ("");
  };
  return (
    <form onSubmit={submit} role="search" className="flex items-center gap-2 rounded-full border border-sky-300 bg-white p-1.5 pl-5 shadow-glass focus-within:border-sky-700">
      <label htmlFor="ask" className="sr-only">Ask about your papers</label>
      <input id="ask" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={autoFocus}
        placeholder="Ask about your papers, e.g. “Can I take a bath?”"
        className="min-h-11 min-w-0 flex-1 bg-transparent font-body text-lg placeholder:text-ink/60 focus:outline-none" />
      <button type="submit" disabled={!q.trim() || lastAsk?.pending} className="btn-primary px-5 disabled:opacity-50">
        <MicIcon className="text-lime" /> Ask
      </button>
    </form>
  );
}

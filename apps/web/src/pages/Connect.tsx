import { useState, type FormEvent } from "react";
import { PageHeader } from "../components/Layout";
import { SERVER_URL } from "../lib/api";
import { normalizeCode, pairLink, setUserCode, userCode, voiceosUrl } from "../lib/user";

/** Shows this browser's pairing code for VoiceOS and other devices, and lets you switch to another code. */
export function Connect() {
  const code = userCode();
  const [copied, setCopied] = useState<"code" | "link" | "mcp" | null>(null);
  const [other, setOther] = useState("");
  const [error, setError] = useState("");

  const copy = async (what: "code" | "link" | "mcp", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      /* clipboard blocked: the text is on screen to copy by hand */
    }
  };

  const useOther = (e: FormEvent) => {
    e.preventDefault();
    const next = normalizeCode(other);
    if (!next) return setError("That doesn’t look like a Halo code. It has 12 letters and numbers, like K7QM-3XPA-9D2F.");
    setUserCode(next);
    location.assign("/home"); // reload so every request and the live connection use the new code
  };

  return (
    <div className="max-w-2xl">
      <PageHeader title="Connect VoiceOS" eyebrow="Your Halo code">
        <p className="mt-3 font-body text-xl text-ink/75">
          Your code keeps your papers separate from everyone else’s. Give VoiceOS your link below so it answers from your papers.
        </p>
      </PageHeader>

      {code ? (
        <div className="space-y-6">
          <section className="card space-y-4" aria-labelledby="code-h">
            <h2 id="code-h" className="label">Your code</h2>
            <p className="select-all font-mono text-4xl font-semibold tracking-widest text-ink [overflow-wrap:anywhere]">{code}</p>
            <button type="button" className="btn-ghost" onClick={() => copy("code", code)}>
              {copied === "code" ? "Copied" : "Copy code"}
            </button>
            <p role="status" className="sr-only">{copied === "code" ? "Code copied" : copied === "mcp" ? "VoiceOS link copied" : copied === "link" ? "Phone link copied" : ""}</p>
          </section>

          <section className="card space-y-3" aria-labelledby="voiceos-h">
            <h2 id="voiceos-h" className="h-display text-2xl">In VoiceOS</h2>
            <p className="select-all rounded-2xl bg-paper p-3 font-mono text-base [overflow-wrap:anywhere]">{voiceosUrl(SERVER_URL, code)}</p>
            <button type="button" className="btn-ink" onClick={() => copy("mcp", voiceosUrl(SERVER_URL, code))}>
              {copied === "mcp" ? "Copied" : "Copy VoiceOS link"}
            </button>
            <ol className="list-decimal space-y-2 pl-6 font-body text-lg">
              <li>In VoiceOS, open <span className="font-semibold">Tell VoiceOS what to build</span>.</li>
              <li>Paste this link and choose <span className="font-semibold">Generate</span>.</li>
              <li>Ask “What’s furosemide for?” The answer comes from these papers.</li>
            </ol>
          </section>

          <section className="card space-y-3" aria-labelledby="phone-h">
            <h2 id="phone-h" className="h-display text-2xl">On your phone</h2>
            <p className="font-body text-lg">Open this link on your phone to photograph your papers into the same place.</p>
            <p className="select-all rounded-2xl bg-paper p-3 font-mono text-base [overflow-wrap:anywhere]">{pairLink(code)}</p>
            <button type="button" className="btn-ghost" onClick={() => copy("link", pairLink(code))}>
              {copied === "link" ? "Copied" : "Copy link"}
            </button>
          </section>

          <p className="font-body text-ink/75">Anyone with this code can see these papers. Only share it with people you trust.</p>
        </div>
      ) : (
        <p className="card font-body text-lg">Halo couldn’t reach its server to make a code, so you’re seeing the shared sample. Try again when you’re online.</p>
      )}

      <form onSubmit={useOther} className="card mt-6 space-y-3" aria-labelledby="other-h" noValidate>
        <h2 id="other-h" className="h-display text-2xl">Have a code from another device?</h2>
        <label htmlFor="other-code" className="block font-body text-lg">Enter it to see those papers here instead.</label>
        <input id="other-code" value={other} onChange={(e) => (setOther(e.target.value), setError(""))}
          autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="K7QM-3XPA-9D2F"
          aria-invalid={Boolean(error)} aria-describedby={error ? "other-err" : undefined}
          className="min-h-12 w-full rounded-2xl border border-sky-300 px-4 font-mono text-xl tracking-widest" />
        {error && <p id="other-err" className="font-body text-red-800">{error}</p>}
        <button type="submit" className="btn-primary">Use this code</button>
      </form>
    </div>
  );
}

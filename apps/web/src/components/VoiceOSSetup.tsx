import { useState } from "react";
import { SERVER_URL } from "../lib/api";
import { userCode, voiceosUrl } from "../lib/user";

/**
 * How to connect VoiceOS: this browser's VoiceOS link (with a copy button) and the three steps.
 * Used on the Connect page and in the connect popup, so both always say the same thing.
 */
export function VoiceOSSetup() {
  const code = userCode();
  const [copied, setCopied] = useState(false);
  if (!code)
    return (
      <p className="rounded-2xl bg-paper p-4 font-body text-lg">
        Halo couldn’t reach its server to make your code, so VoiceOS can’t be connected yet. Try again when you’re online.
      </p>
    );
  const link = voiceosUrl(SERVER_URL, code);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard blocked: the link is on screen to copy by hand */
    }
  };
  return (
    <div className="space-y-5">
      <ol className="space-y-4 font-body text-lg">
        <Step n={1}>
          Copy your Halo link for VoiceOS.
          <span className="mt-2 block select-all rounded-2xl bg-paper p-3 font-mono text-base [overflow-wrap:anywhere]">{link}</span>
          <button type="button" className="btn-ink mt-3" onClick={copy}>{copied ? "Copied" : "Copy VoiceOS link"}</button>
          <span role="status" className="sr-only">{copied ? "VoiceOS link copied" : ""}</span>
        </Step>
        <Step n={2}>
          In VoiceOS, open <span className="font-semibold">Tell VoiceOS what to build</span>, paste the link and choose <span className="font-semibold">Generate</span>.
        </Step>
        <Step n={3}>
          Try it: say <span className="font-semibold">“What’s furosemide for?”</span> The answer comes from your papers, and the line it came from lights up here.
        </Step>
      </ol>
      <p className="font-body text-ink/75">
        Your code is <span className="font-mono font-semibold tracking-wider text-ink">{code}</span>. Anyone with it can see these papers, so only share it with people you trust.
      </p>
    </div>
  );
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="bubble h-8 w-8 shrink-0 bg-sky-100 text-base font-semibold text-sky-700" aria-hidden="true">{n}</span>
      <span className="min-w-0 flex-1 pt-0.5">{children}</span>
    </li>
  );
}

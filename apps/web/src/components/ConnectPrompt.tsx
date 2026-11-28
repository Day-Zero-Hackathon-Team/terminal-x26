import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useLocation } from "react-router-dom";
import { useStore } from "../store";
import { ART } from "../lib/art";
import { VoiceOSSetup } from "./VoiceOSSetup";
import { CheckIcon, ChevronIcon, MicIcon, PillIcon, SpeakerIcon, VoiceOSMark } from "./icons";

// Connected for good on this browser (they said so, or VoiceOS has already asked something).
const CONNECTED_KEY = "halo.voiceosConnected";
// "Skip for now" lasts until the next visit (browser session), then we ask again.
const SKIPPED_KEY = "halo.connectSkipped";

const read = (s: Storage, k: string) => {
  try {
    return s.getItem(k) === "1";
  } catch {
    return false;
  }
};
const write = (s: Storage, k: string) => {
  try {
    s.setItem(k, "1");
  } catch {
    /* private mode: just this page view */
  }
};

/**
 * Before anything else in the app, a popup asks people to connect VoiceOS (most won't find the small
 * Connect button in the header). "Connect VoiceOS" grows the same popup into the setup steps.
 */
export function ConnectPrompt() {
  const { booting, voice } = useStore();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(() => !read(localStorage, CONNECTED_KEY) && !read(sessionStorage, SKIPPED_KEY));
  const [step, setStep] = useState<"ask" | "setup">("ask");
  const dialog = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const opener = useRef<Element | null>(null);

  const shown = open && !booting && pathname !== "/connect";

  // A voice question arrived: VoiceOS is clearly connected, so never ask again.
  useEffect(() => {
    if (voice.length > 0 && open) {
      write(localStorage, CONNECTED_KEY);
      setOpen(false);
    }
  }, [voice.length, open]);

  // While open: remember what had focus, move focus into the popup, and stop the page behind from scrolling.
  useEffect(() => {
    if (!shown) return;
    opener.current = document.activeElement;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
      (opener.current as HTMLElement | null)?.focus?.();
    };
  }, [shown]);

  // Focus the heading on each step so screen readers announce it.
  useEffect(() => {
    if (shown) heading.current?.focus();
  }, [shown, step]);

  if (!shown) return null;

  const skip = () => {
    write(sessionStorage, SKIPPED_KEY);
    setOpen(false);
  };
  const done = () => {
    write(localStorage, CONNECTED_KEY);
    setOpen(false);
  };

  // Keep Tab inside the popup; Escape = skip for now.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") return skip();
    if (e.key !== "Tab" || !dialog.current) return;
    const items = [...dialog.current.querySelectorAll<HTMLElement>("button, a[href], input, [tabindex='0']")].filter((el) => !el.hasAttribute("disabled"));
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && (document.activeElement === first || document.activeElement === heading.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const setup = step === "setup";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0 bg-ink/50 backdrop-blur-sm motion-safe:animate-[fadeup_.25s_ease-out_both]" aria-hidden="true" />
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="connect-h" onKeyDown={onKeyDown}
        className={`relative flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-glass bg-white shadow-lift motion-safe:animate-pop motion-safe:transition-[max-width] motion-safe:duration-300 motion-safe:ease-out ${setup ? "max-w-2xl" : "max-w-md"}`}>
        {/* Art band: the orbit on the first step, slimmer once the instructions need the room. */}
        <div className={`relative shrink-0 overflow-hidden bg-sky-700 transition-[height] duration-300 ease-out motion-reduce:transition-none ${setup ? "h-20" : "h-40"}`}>
          <img src={ART.orbit} alt="" aria-hidden="true" className="h-full w-full object-cover opacity-90" />
          <span className="absolute bottom-3 left-5 inline-flex items-center gap-2 rounded-full bg-ink/70 px-3 py-1.5 text-sm font-medium text-white backdrop-blur">
            <MicIcon /> Works with <VoiceOSMark className="text-sm" />
          </span>
        </div>

        <div className="min-h-0 overflow-y-auto p-6 sm:p-7">
          {!setup ? (
            <div key="ask" className="motion-safe:animate-fadeup">
              <h2 id="connect-h" ref={heading} tabIndex={-1} className="h-display text-2xl leading-tight focus:outline-none sm:text-3xl">
                Get the most out of Halo with VoiceOS
              </h2>
              <p className="mt-3 font-body text-lg text-ink/80">Connect VoiceOS and you can talk to Halo about your papers, hands-free. It takes about a minute.</p>
              <ul className="mt-5 space-y-3 font-body text-lg">
                <Benefit icon={<MicIcon />}>Ask out loud, like “What’s due tonight?”</Benefit>
                <Benefit icon={<SpeakerIcon />}>Hear your summary and medicines read to you</Benefit>
                <Benefit icon={<PillIcon />}>Log a dose just by saying you took it</Benefit>
              </ul>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row-reverse sm:items-center">
                <button type="button" className="btn-ink min-h-12 whitespace-nowrap px-6 text-lg sm:flex-1" onClick={() => setStep("setup")}>
                  Connect VoiceOS <ChevronIcon />
                </button>
                <button type="button" className="btn-ghost min-h-12 whitespace-nowrap px-5" onClick={skip}>Skip for now</button>
              </div>
              <p className="mt-4 text-sm text-ink/70">You can connect any time with <span className="font-semibold">Connect</span> at the top of the page.</p>
            </div>
          ) : (
            <div key="setup" className="motion-safe:animate-fadeup">
              <button type="button" onClick={() => setStep("ask")} className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-sky-700 underline underline-offset-4">
                <ChevronIcon className="rotate-180" /> Back
              </button>
              <h2 id="connect-h" ref={heading} tabIndex={-1} className="h-display text-2xl leading-tight focus:outline-none sm:text-3xl">Connect VoiceOS</h2>
              <p className="mt-2 mb-5 font-body text-lg text-ink/80">Three steps, then you can ask Halo anything about your papers out loud.</p>
              <VoiceOSSetup />
              <div className="mt-7 flex flex-col gap-3 border-t border-sky-100 pt-5 sm:flex-row-reverse sm:items-center">
                <button type="button" className="btn-ink min-h-12 whitespace-nowrap px-6 text-lg" onClick={done}>
                  <CheckIcon /> I’ve connected VoiceOS
                </button>
                <button type="button" className="btn-ghost min-h-12 whitespace-nowrap px-5" onClick={skip}>Skip for now</button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Benefit({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="bubble h-9 w-9 bg-sky-100 text-sky-700" aria-hidden="true">{icon}</span>
      <span className="pt-1">{children}</span>
    </li>
  );
}

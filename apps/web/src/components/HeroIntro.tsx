import { useEffect, useRef, useState } from "react";
import { ART } from "../lib/art";

const SEEN_KEY = "halo.introSeen";
const FADE_MS = 700;
/** Longest we'll wait for the clip (7.85 s) before showing the page anyway. */
const SAFETY_MS = 11_000;

type Phase = "playing" | "fading" | "done";

function shouldPlay(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    return sessionStorage.getItem(SEEN_KEY) !== "1";
  } catch {
    return true;
  }
}

/**
 * The first time someone opens the landing page in a session, the hero card plays the halo brand
 * intro, then cross-fades into the normal hero. `phase` tells the hero when to show its own content.
 * Skipped with reduced motion, if autoplay is blocked, or if the clip fails to load.
 */
export function useHeroIntro() {
  const [phase, setPhase] = useState<Phase>(() => (shouldPlay() ? "playing" : "done"));
  const finish = () => {
    try {
      sessionStorage.setItem(SEEN_KEY, "1");
    } catch {
      /* private mode: just play again next time */
    }
    setPhase((p) => (p === "playing" ? "fading" : p));
  };
  useEffect(() => {
    if (phase !== "fading") return;
    const t = window.setTimeout(() => setPhase("done"), FADE_MS);
    return () => window.clearTimeout(t);
  }, [phase]);
  return { phase, finish };
}

export function HeroIntro({ phase, onFinish }: { phase: Phase; onFinish: () => void }) {
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (phase !== "playing") return;
    const v = video.current;
    // Autoplay can be refused (battery saver, some browsers): then go straight to the page.
    v?.play().catch(onFinish);
    const safety = window.setTimeout(onFinish, SAFETY_MS);
    return () => window.clearTimeout(safety);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  if (phase === "done") return null;
  return (
    // Landscape: the clip fills the card. Portrait (phones): filling would crop the logo, so the whole clip
    // sits in its own 16:9 box in the middle, its top and bottom edges faded into a blurred copy of the
    // same sky behind it.
    <div className={`absolute inset-0 z-20 flex items-center overflow-hidden bg-sky-700 transition-opacity ease-out ${phase === "fading" ? "pointer-events-none opacity-0" : "opacity-100"}`}
      style={{ transitionDuration: `${FADE_MS}ms` }}>
      <img src={ART.introPoster} alt="" aria-hidden="true"
        className="absolute inset-0 hidden h-full w-full scale-125 object-cover blur-2xl portrait:block" />
      <video ref={video} src={ART.introVideo} poster={ART.introPoster} muted playsInline preload="auto"
        aria-hidden="true" tabIndex={-1} onEnded={onFinish} onError={onFinish}
        className="relative h-full w-full object-cover portrait:aspect-video portrait:h-auto portrait:scale-125 portrait:[-webkit-mask-image:linear-gradient(180deg,transparent,#000_18%,#000_82%,transparent)] portrait:[mask-image:linear-gradient(180deg,transparent,#000_18%,#000_82%,transparent)]" />
      {/* The clip itself says "halo · Your discharge papers, spoken plainly"; screen readers get the real hero text. */}
      <button type="button" onClick={onFinish}
        className="absolute bottom-5 right-5 rounded-full border border-white/70 bg-white/15 px-4 py-2 text-sm font-semibold text-white backdrop-blur hover:bg-white/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        Skip intro
      </button>
    </div>
  );
}

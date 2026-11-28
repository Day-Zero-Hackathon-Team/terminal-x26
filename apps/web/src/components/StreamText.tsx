import { useEffect, useMemo, useState } from "react";

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * Words blur and fade in one after another, as if the answer is being written. The whole thing
 * takes about a second at most. Screen readers get the full text at once; with reduced motion it
 * simply appears.
 */
export function StreamText({ text, animate = true }: { text: string; animate?: boolean }) {
  const tokens = useMemo(() => text.match(/\S+\s*/g) ?? [], [text]);
  const [shown, setShown] = useState(() => (animate && !reducedMotion() ? 0 : tokens.length));

  useEffect(() => {
    if (!animate || reducedMotion()) {
      setShown(tokens.length);
      return;
    }
    setShown(0);
    const every = Math.min(45, Math.max(18, 1000 / Math.max(1, tokens.length)));
    let n = 0;
    const id = window.setInterval(() => {
      n += 1;
      setShown(n);
      if (n >= tokens.length) window.clearInterval(id);
    }, every);
    return () => window.clearInterval(id);
  }, [tokens, animate]);

  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {tokens.map((t, i) => (
          <span key={i} className={`transition-[opacity,filter] duration-300 ease-out ${i < shown ? "opacity-100 blur-0" : "opacity-0 blur-[3px]"}`}>
            {t}
          </span>
        ))}
      </span>
    </>
  );
}

/** True for a few seconds after `at`, so only fresh answers stream in. */
export const isFresh = (at: string | number | undefined, ms = 8000) =>
  at !== undefined && Date.now() - new Date(at).getTime() < ms;

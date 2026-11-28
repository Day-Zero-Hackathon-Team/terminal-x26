import { useEffect, useRef, type CSSProperties, type DependencyList } from "react";

/**
 * Scroll reveal: every element inside the returned ref marked `data-reveal` fades and rises in the
 * first time it scrolls into view (styles in index.css). Elements added later (e.g. a new banner)
 * are picked up too. With reduced motion, index.css shows them straight away.
 */
export function useScrollReveal<T extends HTMLElement = HTMLDivElement>(deps: DependencyList = []) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const show = (el: Element) => el.setAttribute("data-revealed", "");
    const pending = () => root.querySelectorAll("[data-reveal]:not([data-revealed])");
    if (!("IntersectionObserver" in window)) {
      pending().forEach(show);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          // Also reveal anything a fast scroll or jump link skipped past, so nothing stays hidden above.
          if (!e.isIntersecting && e.boundingClientRect.bottom > 0) continue;
          show(e.target);
          io.unobserve(e.target);
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.1 },
    );
    // Anything already on screen shows right away (the stagger still comes from --reveal-delay);
    // the rest waits for the observer.
    const inView = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.top < window.innerHeight * 0.92 && r.bottom > 0;
    };
    const watch = () =>
      pending().forEach((el) => {
        if (inView(el)) show(el);
        else io.observe(el);
      });
    watch();
    const mo = new MutationObserver(watch);
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

/** Stagger siblings: `style={revealDelay(i)}` on the i-th `data-reveal` element. */
export const revealDelay = (i: number, step = 80, base = 0) =>
  ({ "--reveal-delay": `${base + i * step}ms` }) as CSSProperties;

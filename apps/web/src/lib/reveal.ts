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
    // Reached = on screen or already scrolled past. Reached elements show right away (the stagger
    // still comes from --reveal-delay); the rest wait for the observer.
    const reached = (el: Element) => el.getBoundingClientRect().top < window.innerHeight * 0.92;
    const watch = () =>
      pending().forEach((el) => {
        if (reached(el)) show(el);
        else io.observe(el);
      });
    watch();
    const mo = new MutationObserver(watch);
    mo.observe(root, { childList: true, subtree: true });
    // The observer only reports changes, so a jump straight past an element (End key, jump link)
    // never fires for it. A once-per-frame sweep on scroll catches those.
    let frame = 0;
    const sweep = () => {
      frame = 0;
      pending().forEach((el) => {
        if (!reached(el)) return;
        show(el);
        io.unobserve(el);
      });
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(sweep);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      io.disconnect();
      mo.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return ref;
}

/** Stagger siblings: `style={revealDelay(i)}` on the i-th `data-reveal` element. */
export const revealDelay = (i: number, step = 80, base = 0) =>
  ({ "--reveal-delay": `${base + i * step}ms` }) as CSSProperties;

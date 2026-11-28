import { useEffect, useLayoutEffect, useRef } from "react";
import { useStore } from "./store";
import { Header } from "./components/Header";
import { VoiceRail } from "./components/VoiceRail";
import { OriginalSheet } from "./components/OriginalSheet";
import { Footer } from "./components/Footer";
import { LoadView, ProgressView } from "./views/LoadView";
import { SummaryView } from "./views/SummaryView";
import { TodayView } from "./views/TodayView";

export function App() {
  const { booting, loading, record, view, sheetOpen, dispatch, focusSection } = useStore();
  const hdr = useRef<HTMLDivElement>(null);

  // New papers or a new view start at the top (unless a voice command asked for a section).
  useEffect(() => {
    if (!focusSection) window.scrollTo({ top: 0 });
  }, [view, record?.id, focusSection]);

  // Side panels stick below the header; its height changes with the text size, so measure it.
  useLayoutEffect(() => {
    if (!hdr.current) return;
    const ro = new ResizeObserver(([e]) =>
      document.documentElement.style.setProperty("--hdr", `${Math.ceil(e.borderBoxSize[0].blockSize)}px`),
    );
    ro.observe(hdr.current);
    return () => ro.disconnect();
  }, []);

  const main = booting ? (
    <p role="status" className="p-10 text-lg text-ink/75">Opening Halo…</p>
  ) : loading ? (
    <ProgressView />
  ) : !record ? (
    <LoadView />
  ) : (
    <div className="mx-auto max-w-6xl px-6 py-8 lg:px-10">
      {view === "summary" ? <SummaryView /> : <TodayView />}
      <Footer />
    </div>
  );

  const showSheet = !!record && sheetOpen && !loading;
  const panel = "lg:sticky lg:top-[var(--hdr,4.5rem)] lg:h-[calc(100vh-var(--hdr,4.5rem))]";

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-5 focus:py-3 focus:text-white">
        Skip to content
      </a>
      <div ref={hdr} className="sticky top-0 z-30"><Header /></div>

      <div className={`lg:grid ${showSheet ? "lg:grid-cols-[minmax(0,1fr)_min(26rem,30vw)_min(24rem,27vw)]" : "lg:grid-cols-[minmax(0,1fr)_min(24rem,30vw)]"}`}>
        <main id="main" tabIndex={-1} className="@container min-w-0 focus:outline-none">{main}</main>

        {showSheet && (
          <>
            {/* Below lg the sheet is a drawer over the page. */}
            <button type="button" aria-label="Close original sheet" onClick={() => dispatch({ type: "sheet", open: false })}
              className="fixed inset-0 z-30 bg-ink/40 lg:hidden" />
            <div className={`fixed inset-y-0 right-0 z-40 w-full max-w-md shadow-lift lg:static lg:z-auto lg:max-w-none lg:shadow-none ${panel}`}>
              <OriginalSheet />
            </div>
          </>
        )}

        <div className={panel}><VoiceRail /></div>
      </div>
    </div>
  );
}

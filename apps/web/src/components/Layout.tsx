import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useStore } from "../store";
import { Header } from "./Header";
import { OriginalSheet } from "./OriginalSheet";
import { VoiceRail, VoiceSheet } from "./VoiceRail";
import { Footer } from "./Footer";
import { ConnectPrompt } from "./ConnectPrompt";

/** Turns store navigation requests (ui.navigate, job finished, ask) into router navigation. */
export function NavBridge() {
  const { navTo, dispatch } = useStore();
  const navigate = useNavigate();
  useEffect(() => {
    if (!navTo) return;
    navigate(navTo);
    dispatch({ type: "navigate", to: null });
  }, [navTo, navigate, dispatch]);
  return null;
}

/** Every app page: header, the page, the papers side panel (desktop) and the voice rail. */
export function AppLayout() {
  const { record, sheetOpen, dispatch } = useStore();
  const { pathname } = useLocation();
  const hdr = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  const [hdrHidden, setHdrHidden] = useState(false);

  // Side panels stick below the header; its height changes with text size, so measure it.
  useLayoutEffect(() => {
    if (!hdr.current) return;
    const ro = new ResizeObserver(([e]) =>
      document.documentElement.style.setProperty("--hdr", `${Math.ceil(e.borderBoxSize[0].blockSize)}px`),
    );
    ro.observe(hdr.current);
    return () => ro.disconnect();
  }, []);

  // New page: start at the top and move focus to the page heading region for screen readers.
  useEffect(() => {
    window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
    setHdrHidden(false);
  }, [pathname]);

  // A tall header (phone, or Larger text) slides away while scrolling down and comes back on any
  // scroll up; at 200% text on a phone it would otherwise cover over half the screen. A short header
  // (desktop at normal size) never moves.
  useEffect(() => {
    let last = window.scrollY;
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      const h = hdr.current?.offsetHeight ?? 0;
      const tall = h > window.innerHeight * 0.12;
      const focusInside = !!hdr.current?.contains(document.activeElement);
      if (!tall || focusInside || y < h) setHdrHidden(false);
      else if (y - last > 6) setHdrHidden(true);
      else if (last - y > 6) setHdrHidden(false);
      last = y;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
    };
  }, []);

  const showSheet = !!record && sheetOpen;
  const panel = "lg:sticky lg:top-[var(--hdr,4.5rem)] lg:h-[calc(100vh-var(--hdr,4.5rem))]";

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-5 focus:py-3 focus:text-white">
        Skip to content
      </a>
      <div ref={hdr} onFocusCapture={() => setHdrHidden(false)}
        className={`sticky top-0 z-30 transition-transform duration-300 ease-out motion-reduce:transition-none ${hdrHidden ? "-translate-y-full" : ""}`}>
        <Header />
      </div>

      <div className={`lg:grid ${showSheet ? "lg:grid-cols-[minmax(0,1fr)_min(26rem,30vw)_min(22rem,24vw)]" : "lg:grid-cols-[minmax(0,1fr)_min(22rem,26vw)]"}`}>
        <main id="main" ref={mainRef} tabIndex={-1} className="@container min-w-0 pb-28 focus:outline-none lg:pb-0">
          <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
            <div key={pathname} className="motion-safe:animate-fadeup"><Outlet /></div>
            <Footer />
          </div>
        </main>

        {showSheet && (
          <>
            <button type="button" aria-label="Close your papers" onClick={() => dispatch({ type: "sheet", open: false })}
              className="fixed inset-0 z-30 bg-ink/40 lg:hidden" />
            <div className={`fixed inset-y-0 right-0 z-40 w-full max-w-md shadow-lift lg:static lg:z-auto lg:max-w-none lg:shadow-none ${panel}`}>
              <OriginalSheet />
            </div>
          </>
        )}

        <div className={`hidden lg:block ${panel}`}><VoiceRail /></div>
      </div>
      <VoiceSheet />
      <ConnectPrompt />
    </div>
  );
}

/** Pages that need loaded papers send you to Add your papers first. */
export function RequireRecord({ children }: { children: ReactNode }) {
  const { record, booting } = useStore();
  if (booting) return <p role="status" className="py-10 text-lg text-ink/75">Opening Halo…</p>;
  if (!record) return <Navigate to="/add" replace />;
  return <>{children}</>;
}

/** Page title + h1 in one place. */
export function PageHeader({ title, eyebrow, children, art }: { title: string; eyebrow?: string; children?: ReactNode; art?: string }) {
  useEffect(() => {
    document.title = `${title} · Halo`;
  }, [title]);
  return (
    <header className={`mb-5 ${art ? "flex items-center gap-6" : ""}`}>
      <div className="min-w-0 flex-1">
        {eyebrow && <p className="label">{eyebrow}</p>}
        <h1 className="h-display text-3xl leading-tight @3xl:text-4xl">{title}</h1>
        {children}
      </div>
      {art && (
        <img src={art} alt="" aria-hidden="true"
          className="hidden h-32 w-44 shrink-0 rounded-card object-cover shadow-glass @2xl:block @4xl:h-40 @4xl:w-56" />
      )}
    </header>
  );
}

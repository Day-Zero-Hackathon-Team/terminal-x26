import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useStore } from "../store";
import { Header } from "./Header";
import { OriginalSheet } from "./OriginalSheet";
import { VoiceRail, VoiceSheet } from "./VoiceRail";
import { Footer } from "./Footer";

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
  }, [pathname]);

  // The Ask page shows the papers inline, so the side panel would be a duplicate there.
  const showSheet = !!record && sheetOpen && pathname !== "/ask";
  const panel = "lg:sticky lg:top-[var(--hdr,4.5rem)] lg:h-[calc(100vh-var(--hdr,4.5rem))]";

  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-ink focus:px-5 focus:py-3 focus:text-white">
        Skip to content
      </a>
      <div ref={hdr} className="sticky top-0 z-30"><Header /></div>

      <div className={`lg:grid ${showSheet ? "lg:grid-cols-[minmax(0,1fr)_min(26rem,30vw)_min(22rem,24vw)]" : "lg:grid-cols-[minmax(0,1fr)_min(22rem,26vw)]"}`}>
        <main id="main" ref={mainRef} tabIndex={-1} className="@container min-w-0 pb-28 focus:outline-none lg:pb-0">
          <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-10">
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

/** Page title + h1 in one place. `art` adds an illustration on the right on wider screens. */
export function PageHeader({ title, eyebrow, children, art }: { title: string; eyebrow?: string; children?: ReactNode; art?: string }) {
  useEffect(() => {
    document.title = `${title} · Halo`;
  }, [title]);
  return (
    <header className={`mb-8 ${art ? "flex items-center gap-6" : ""}`}>
      <div className="min-w-0 flex-1">
        {eyebrow && <p className="label">{eyebrow}</p>}
        <h1 className="h-display text-4xl leading-tight @3xl:text-5xl">{title}</h1>
        {children}
      </div>
      {art && (
        <img src={art} alt="" aria-hidden="true"
          className="hidden h-36 w-48 shrink-0 rounded-3xl object-cover shadow-glass @2xl:block @4xl:h-44 @4xl:w-60" />
      )}
    </header>
  );
}

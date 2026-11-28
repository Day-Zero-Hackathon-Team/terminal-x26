import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Link, NavLink } from "react-router-dom";
import { useStore, type TextSize } from "../store";
import { CheckIcon, ChevronIcon, DocIcon, HaloMark, VoiceOSMark } from "./icons";

export const PAGES = [
  { to: "/home", label: "Home" },
  { to: "/summary", label: "Summary" },
  { to: "/medicines", label: "Medicines" },
  { to: "/ask", label: "Ask" },
  { to: "/help", label: "Get help" },
] as const;

export function Header() {
  const { record, dispatch, sheetOpen, live, offline, demo } = useStore();
  return (
    <header className="border-b border-sky-100 bg-white/90 backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6 xl:gap-x-5">
        <Link to="/" className="flex items-center gap-2 text-ink" aria-label="Halo, home page">
          <HaloMark className="h-6 w-9 text-sky-700" />
          <span className="font-brand text-3xl leading-none">halo</span>
        </Link>

        {/* Controls share the logo row; only on wide screens (where everything fits one row) do they move after the nav. */}
        <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-x-3 gap-y-2 xl:order-last">
          <ConnectionStatus live={live} demo={demo} offline={offline} />
          <NavLink to="/connect"
            className={({ isActive }) => `inline-flex min-h-11 items-center rounded-full border border-sky-300 px-3 text-sm font-semibold ${isActive ? "bg-sky-100 text-ink" : "text-ink hover:bg-sky-100"}`}>
            Connect
          </NavLink>
          <TextSizeMenu />
        </div>

        {record && (
          <nav aria-label="Pages" className="no-scrollbar -mx-4 flex w-[calc(100%+2rem)] items-center gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0">
            {PAGES.map((p) => (
              <NavLink key={p.to} to={p.to}
                className={({ isActive }) => `inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-base font-semibold transition-colors duration-200 xl:px-4 ${isActive ? "bg-sky-100 text-ink" : "text-ink/75 hover:text-ink"}`}>
                {p.label}
              </NavLink>
            ))}
            <button type="button" aria-pressed={sheetOpen} aria-label="Papers" title="Show your papers"
              onClick={() => dispatch({ type: "sheet", open: !sheetOpen })}
              className={`hidden min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-base font-semibold lg:inline-flex xl:px-4 ${sheetOpen ? "bg-sky-100 text-ink" : "text-ink/75 hover:text-ink"}`}>
              <DocIcon /> <span className="hidden xl:inline">Papers</span>
            </button>
            <NavLink to="/add" className={({ isActive }) => `ml-1 inline-flex min-h-11 shrink-0 items-center rounded-full border border-sky-300 px-4 text-base font-semibold ${isActive ? "bg-ink text-white" : "text-ink hover:bg-sky-100"}`}>
              + Add papers
            </NavLink>
          </nav>
        )}
      </div>
    </header>
  );
}

const SIZES: { size: TextSize; label: string }[] = [
  { size: "100", label: "Normal" },
  { size: "125", label: "Large" },
  { size: "150", label: "Larger" },
  { size: "200", label: "Largest" },
];

/** Text size as one button + dropdown (ACCESSIBILITY.md §3.1: 100 / 125 / 150 / 200%). */
function TextSizeMenu() {
  const { textSize, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const items = useRef<(HTMLButtonElement | null)[]>([]);

  // Close on a click outside.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  // When it opens, focus the current size so arrow keys start from there.
  useEffect(() => {
    if (open) items.current[Math.max(0, SIZES.findIndex((s) => s.size === textSize))]?.focus();
  }, [open, textSize]);

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  const onMenuKey = (e: KeyboardEvent) => {
    const i = items.current.findIndex((el) => el === document.activeElement);
    const go = (n: number) => items.current[(n + SIZES.length) % SIZES.length]?.focus();
    if (e.key === "ArrowDown") go(i + 1);
    else if (e.key === "ArrowUp") go(i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(SIZES.length - 1);
    else if (e.key === "Escape" || e.key === "Tab") return close();
    else return;
    e.preventDefault();
  };

  const current = SIZES.find((s) => s.size === textSize) ?? SIZES[0];

  return (
    <div ref={wrap} className="relative">
      <button ref={button} type="button" aria-haspopup="menu" aria-expanded={open}
        aria-label={`Text size: ${current.label}`}
        onClick={() => setOpen(!open)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setOpen(true); }
        }}
        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-sky-300 bg-white px-4 text-base font-semibold text-ink hover:bg-sky-100">
        <span className="text-base font-semibold leading-none" aria-hidden="true">Aa</span>
        <span className="hidden xl:inline">Text size</span>
        <ChevronIcon className={`transition-transform ${open ? "-rotate-90" : "rotate-90"}`} />
      </button>

      {open && (
        <div role="menu" aria-label="Text size" onKeyDown={onMenuKey}
          className="absolute right-0 top-full z-40 mt-2 w-56 rounded-2xl border border-sky-100 bg-white p-1.5 shadow-lift">
          {SIZES.map((s, i) => {
            const on = s.size === textSize;
            return (
              <button key={s.size} ref={(el) => { items.current[i] = el; }} type="button"
                role="menuitemradio" aria-checked={on} tabIndex={-1}
                onClick={() => { dispatch({ type: "textSize", size: s.size }); close(); }}
                className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left ${on ? "bg-sky-100" : "hover:bg-sky-100/60"}`}>
                <span className="grid w-5 place-items-center text-sky-700">{on && <CheckIcon />}</span>
                <span className="flex-1 font-semibold">{s.label}</span>
                <span className="text-sm text-ink/75">{s.size}%</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ConnectionStatus({ live, demo, offline }: { live: boolean; demo: boolean; offline: boolean }) {
  if (demo)
    return <span className="rounded-full border border-ink bg-lime px-3 py-1 text-sm font-semibold">Demo playback (not live)</span>;
  const label = offline ? "Sample data" : live ? <><VoiceOSMark className="text-sm text-ink" /> live</> : "Connecting…";
  const title = offline ? "Server offline, showing the built-in sample" : undefined;
  return (
    <span className="inline-flex items-center gap-2 text-sm font-medium text-ink/75" title={title} role="status">
      <span className={`h-2.5 w-2.5 rounded-full ${live ? "bg-sky-700 motion-safe:animate-pulse" : "border-2 border-ink/50"}`} aria-hidden="true" />
      {label}
      {offline && <span className="sr-only">: the server is offline, so Halo is showing the built-in sample</span>}
    </span>
  );
}

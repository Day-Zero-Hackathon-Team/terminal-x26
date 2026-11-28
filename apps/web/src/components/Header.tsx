import { useStore } from "../store";
import { DocIcon, HaloMark, VoiceOSMark } from "./icons";

export function Header() {
  const { record, view, dispatch, sheetOpen, textSize, ws, offline, demo } = useStore();
  const live = ws === "open" && !offline;
  return (
    <header className="sticky top-0 z-30 border-b border-sky-100 bg-white/90 backdrop-blur">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 px-6 py-3">
        <a href="/" className="flex items-center gap-2 text-ink" aria-label="Halo home">
          <HaloMark className="h-7 w-10 text-sky-700" />
          <span className="h-display text-3xl leading-none">halo</span>
        </a>

        {record && (
          <nav aria-label="Views" className="flex rounded-full bg-sky-100 p-1">
            {(["summary", "today"] as const).map((v) => (
              <button key={v} type="button" aria-current={view === v ? "page" : undefined}
                onClick={() => dispatch({ type: "view", view: v })}
                className={`min-h-10 rounded-full px-5 text-base font-semibold capitalize ${view === v ? "bg-white text-ink shadow-sm" : "text-ink/75 hover:text-ink"}`}>
                {v}
              </button>
            ))}
            <button type="button" aria-pressed={sheetOpen} onClick={() => dispatch({ type: "sheet", open: !sheetOpen })}
              className={`ml-1 inline-flex min-h-10 items-center gap-1.5 rounded-full px-5 text-base font-semibold ${sheetOpen ? "bg-ink text-white" : "text-ink/75 hover:text-ink"}`}>
              <DocIcon /> Original sheet
            </button>
          </nav>
        )}

        <div className="ml-auto flex flex-wrap items-center gap-3">
          <div role="group" aria-label="Text size" className="flex items-center rounded-full border border-sky-300 bg-white p-1">
            <span className="px-2 text-sm font-medium text-ink/75">Text</span>
            {(["100", "125", "150"] as const).map((s, i) => (
              <button key={s} type="button" aria-pressed={textSize === s} aria-label={`Text size ${s}%`}
                onClick={() => dispatch({ type: "textSize", size: s })}
                className={`h-display min-h-9 min-w-9 rounded-full px-2 leading-none ${textSize === s ? "bg-ink text-white" : "hover:bg-sky-100"}`}
                style={{ fontSize: `${1 + i * 0.25}rem` }}>
                A
              </button>
            ))}
          </div>
          <ConnectionPill live={live} demo={demo} offline={offline} />
        </div>
      </div>
    </header>
  );
}

function ConnectionPill({ live, demo, offline }: { live: boolean; demo: boolean; offline: boolean }) {
  if (demo)
    return <span className="rounded-full border border-ink bg-lime px-4 py-2 text-sm font-semibold">Demo playback (not live)</span>;
  if (offline)
    return <span className="rounded-full border border-sky-300 bg-white px-4 py-2 text-sm font-semibold text-ink/75">Server offline · sample data</span>;
  return (
    <span className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold ${live ? "bg-lime text-ink" : "bg-sky-100 text-ink/75"}`}>
      <span className={`h-2.5 w-2.5 rounded-full ${live ? "bg-sky-700 motion-safe:animate-pulse" : "border-2 border-ink/50"}`} />
      {live ? <><VoiceOSMark className="text-base" /> link live</> : "Connecting…"}
    </span>
  );
}

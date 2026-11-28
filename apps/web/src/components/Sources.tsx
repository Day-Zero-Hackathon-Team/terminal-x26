import { useId, useState, type ReactNode } from "react";
import { useStore } from "../store";
import { isLine, linesFor, sourceLabel } from "../lib/sources";
import type { SourceId } from "../types";
import { ChevronIcon, DocIcon } from "./icons";

export function SourceChip({ id }: { id: SourceId }) {
  const { showSources } = useStore();
  if (!isLine(id)) {
    return <span className="chip cursor-default border-sky-100 text-ink/75 hover:bg-white">{sourceLabel(id)}</span>;
  }
  return (
    <button type="button" className="chip" onClick={() => showSources([id])} aria-label={`Show ${sourceLabel(id)} on the original sheet`}>
      <DocIcon /> {sourceLabel(id)}
    </button>
  );
}

export function SourceChips({ ids }: { ids: SourceId[] }) {
  if (!ids.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {ids.map((id) => <SourceChip key={id} id={id} />)}
    </div>
  );
}

/** "Source" toggle: quotes the original lines and links them to the sheet. `children` go above the quotes. */
export function SourceToggle({ ids, dark = false, label = "Source", children }: { ids: SourceId[]; dark?: boolean; label?: string; children?: ReactNode }) {
  const { record, showSources } = useStore();
  const [open, setOpen] = useState(false);
  const panel = useId();
  if (!record || !ids.length) return null;
  const quoted = linesFor(ids, record.lines);
  const other = ids.filter((id) => !isLine(id));
  return (
    <div>
      <button type="button" aria-expanded={open} aria-controls={panel} onClick={() => setOpen(!open)}
        className={`inline-flex min-h-11 items-center gap-1 rounded-full text-left text-sm font-semibold ${dark ? "text-lime hover:text-white" : "text-sky-700 hover:text-sky-900"}`}>
        <ChevronIcon className={`transition-transform ${open ? "rotate-90" : ""}`} /> {label}
        <span className="sr-only">: where does this come from?</span>
      </button>
      {open && (
        <div id={panel} className="mt-1 space-y-3 rounded-2xl bg-sky-100 p-4 text-ink">
          {children}
          {quoted.map((l) => (
            <p key={l.id} className="flex gap-3 font-mono text-sm leading-relaxed">
              <span className="shrink-0 text-ink/75">L{l.n}</span>
              <span>“{l.text}”</span>
            </p>
          ))}
          {other.length > 0 && <SourceChips ids={other} />}
          {quoted.length > 0 && (
            <button type="button" className="btn-ghost min-h-10 px-4 text-sm" onClick={() => showSources(ids)}>
              <DocIcon /> Show on the original sheet
            </button>
          )}
        </div>
      )}
    </div>
  );
}

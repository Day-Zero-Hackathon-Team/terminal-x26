import { useId, useState, type ReactNode } from "react";
import { useStore } from "../store";
import { isLine, linesFor, sourceLabel } from "../lib/sources";
import type { SourceId } from "../types";
import { ChevronIcon, DocIcon } from "./icons";

export function SourceChip({ id }: { id: SourceId }) {
  const { showSources, record } = useStore();
  if (!isLine(id)) {
    const l = record?.lookups[id];
    return <span className="chip cursor-default border-sky-100 text-ink/75 hover:bg-white" title={l?.text}>{l?.label ?? sourceLabel(id)}</span>;
  }
  return (
    <button type="button" className="chip" onClick={() => showSources([id])} aria-label={`Show ${sourceLabel(id)} on your papers`}>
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

const kindLabel = { drug: "FDA drug label", term: "Medical term", record: "Hospital record" } as const;

/** "Where does this come from?": the paper lines, then the FDA label / term / hospital-record entries. */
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
          {quoted.length > 0 && (
            <div className="space-y-1.5">
              <p className="label">On your papers</p>
              {quoted.map((l) => (
                <p key={l.id} className="flex gap-3 font-mono text-sm leading-relaxed">
                  <span className="shrink-0 text-ink/75">L{l.n}</span>
                  <span>“{l.text}”</span>
                </p>
              ))}
            </div>
          )}
          {other.map((id) => {
            const l = record.lookups[id];
            return (
              <div key={id} className="rounded-xl bg-white p-3">
                <p className="label">{l ? kindLabel[l.kind] : sourceLabel(id)}</p>
                <p className="mt-1 font-body">{l ? l.text : "No details for this source yet."}</p>
                {l?.kind === "drug" && <p className="mt-1 text-sm text-ink/75">General information from the FDA label, not your doctor’s instructions.</p>}
              </div>
            );
          })}
          {quoted.length > 0 && (
            <button type="button" className="btn-ghost min-h-10 px-4 text-sm" onClick={() => showSources(ids)}>
              <DocIcon /> Show on your papers
            </button>
          )}
        </div>
      )}
    </div>
  );
}

import { useId, useState, type ReactNode } from "react";
import { useStore } from "../store";
import { isLine, linesFor, sourceLabel } from "../lib/sources";
import type { SourceId } from "../types";
import { DocIcon } from "./icons";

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

/** Quotes the original lines and links them to the sheet. `children` go above the quotes. */
export function SourcePanel({ id, ids, children }: { id?: string; ids: SourceId[]; children?: ReactNode }) {
  const { record, showSources } = useStore();
  if (!record) return null;
  const quoted = linesFor(ids, record.lines);
  const other = ids.filter((x) => !isLine(x));
  return (
    <div id={id} className="mt-3 space-y-3 rounded-2xl bg-white p-4 text-ink ring-1 ring-sky-100">
      {children}
      {quoted.length > 0 && <p className="label">From your papers</p>}
      {quoted.map((l) => (
        <p key={l.id} className="flex gap-3 text-[0.9375rem] leading-relaxed">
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
  );
}

/** Small round document button that opens a SourcePanel. */
export function SourceButton({ open, onClick, controls, label = "Where does this come from?" }: { open: boolean; onClick: () => void; controls: string; label?: string }) {
  return (
    <button type="button" aria-expanded={open} aria-controls={controls} onClick={onClick} aria-label={label} title={label}
      className={`bubble h-11 w-11 transition-colors ${open ? "bg-sky-700 text-white" : "text-sky-700 hover:bg-sky-100"}`}>
      <DocIcon />
    </button>
  );
}

/** A row with its content on the left and a source button on the right; the source opens underneath. */
export function SourceRow({ ids, details, detailsLabel, children, className = "" }: {
  ids: SourceId[]; details?: ReactNode; detailsLabel?: string; children: ReactNode; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const panel = useId();
  return (
    <div className={className}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">{children}</div>
        {(ids.length > 0 || details) && (
          <SourceButton open={open} onClick={() => setOpen(!open)} controls={panel} label={detailsLabel} />
        )}
      </div>
      {open && <SourcePanel id={panel} ids={ids}>{details}</SourcePanel>}
    </div>
  );
}

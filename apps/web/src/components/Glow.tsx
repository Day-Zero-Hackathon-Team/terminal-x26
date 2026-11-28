import { useMemo, type ReactNode } from "react";
import { useStore } from "../store";
import { expandAll, overlaps } from "../lib/sources";
import type { SourceId } from "../types";

/**
 * Glows when a voice answer or ui.highlight cites any of these sources. `as` keeps list semantics.
 * Put the resting background in `rest`, not `className`: two bg utilities on one element resolve by
 * stylesheet order, which would hide the highlight fill.
 */
export function Glow({ sources, children, className = "", rest = "", as: Tag = "div", active = false, dark = false }: {
  sources: SourceId[]; children: ReactNode; className?: string; rest?: string; as?: "div" | "li" | "tr"; active?: boolean; dark?: boolean;
}) {
  const { highlight, highlightAt } = useStore();
  const lit = useMemo(() => expandAll(highlight), [highlight]);
  const on = active || (highlight.length > 0 && overlaps(sources, lit));
  return (
    <Tag key={on ? highlightAt : 0} data-glow={on || undefined}
      className={`${className} ${on ? (dark ? "bg-white/15 ring-[3px] ring-lime motion-safe:animate-glow" : "bg-lime/70 ring-[3px] ring-sky-700 motion-safe:animate-glow") : rest}`}>
      {children}
    </Tag>
  );
}

import { useEffect, useMemo, useRef } from "react";
import { useStore } from "../store";
import { expandAll } from "../lib/sources";
import { CloseIcon } from "./icons";

export function OriginalSheet() {
  const { record, highlight, highlightAt, dispatch } = useStore();
  const lit = useMemo(() => expandAll(highlight), [highlight]);
  const box = useRef<HTMLDivElement>(null);

  // ui.highlight → scroll the first lit line into view.
  useEffect(() => {
    if (!highlight.length || !box.current) return;
    const first = box.current.querySelector<HTMLElement>("[data-lit='true']");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    first?.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }, [highlight, highlightAt]);

  if (!record) return null;
  const pages = [...new Set(record.lines.map((l) => l.page))];
  return (
    <section aria-label="Original sheet" className="flex h-full flex-col border-l border-sky-100 bg-white">
      <div className="flex items-center justify-between gap-2 border-b border-sky-100 px-5 py-3">
        <div>
          <h2 className="h-display text-2xl">Original sheet</h2>
          <p className="text-sm text-ink/75">Exactly as written. Lines glow when an answer uses them.</p>
        </div>
        <button type="button" onClick={() => dispatch({ type: "sheet", open: false })}
          className="grid h-11 w-11 place-items-center rounded-full hover:bg-sky-100" aria-label="Close original sheet">
          <CloseIcon />
        </button>
      </div>
      <div ref={box} className="flex-1 overflow-y-auto px-3 py-4">
        {pages.map((p) => (
          <div key={p} className="mb-4">
            <p className="label px-2 pb-2">Page {p}</p>
            <ol>
              {record.lines.filter((l) => l.page === p).map((l) => {
                const on = lit.has(l.id);
                return (
                  <li key={`${l.id}-${on ? highlightAt : 0}`} data-lit={on}
                    className={`flex gap-3 rounded-[0.625rem] border-2 px-2 py-1.5 text-[0.9375rem] leading-relaxed ${on ? "border-sky-700 bg-lime motion-safe:animate-glow" : "border-transparent"}`}>
                    <span className="w-7 shrink-0 text-right text-sm font-medium text-ink/75">{l.n}</span>
                    <span className={on ? "font-semibold" : ""}>{l.text}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </div>
    </section>
  );
}

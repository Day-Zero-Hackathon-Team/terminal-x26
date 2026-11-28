import { useStore } from "../store";
import { linesFor } from "../lib/sources";
import { PageHeader } from "../components/Layout";
import { Glow } from "../components/Glow";
import { SourceToggle } from "../components/Sources";
import { AlertIcon, PhoneIcon } from "../components/icons";
import type { Warning } from "../types";

const GROUPS: { action: Warning["action"]; title: string; who: string; urgent: boolean }[] = [
  { action: "call_911", title: "Call 911 right away if you have:", who: "Call 911", urgent: true },
  { action: "go_to_er", title: "Go to the emergency room if you have:", who: "Go to the nearest ER", urgent: true },
  { action: "call_doctor", title: "Call your doctor if you have:", who: "Call your doctor’s office", urgent: false },
];

export function Help() {
  const { record, reading } = useStore();
  if (!record) return null;
  const voiceId = reading?.by === "voice" && reading.section === "warnings" ? record.warnings[reading.index]?.id : null;

  return (
    <div>
      <PageHeader title="Get help" eyebrow="When to get help">
        <p className="mt-3 font-body text-xl text-ink/75">Word for word from your papers. If you’re not sure, call. In an emergency, always call 911.</p>
      </PageHeader>

      <a href="tel:911" className="btn-ink hover-911 mb-8 min-h-20 w-full rounded-[1.5rem] text-2xl shadow-lift">
        <PhoneIcon className="h-8 w-8" /> Call 911
      </a>

      <div className="space-y-6">
        {GROUPS.map((g) => {
          const list = record.warnings.filter((w) => w.action === g.action);
          if (!list.length) return null;
          return (
            <section key={g.action} aria-labelledby={`${g.action}-h`} className="card space-y-5 p-6 @3xl:p-7">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 id={`${g.action}-h`} className="h-display text-2xl">{g.title}</h2>
                {g.action === "call_doctor" ? (
                  <span className="font-semibold">{record.attending ? `${record.attending}${record.hospital ? `, ${record.hospital}` : ""}` : g.who}</span>
                ) : g.action === "call_911" ? null : (
                  <span className="font-semibold text-sky-900">{g.who}</span>
                )}
              </div>
              <ul className="space-y-2.5">
                {list.map((w) => {
                  // Word for word: the warning's own lines on the papers; the plain rewrite only as a helper.
                  const paper = linesFor(w.sources, record.lines).map((l) => l.text).join(" ");
                  return (
                    <Glow as="li" key={w.id} sources={w.sources} active={voiceId === w.id} className="rounded-2xl p-4" rest="bg-paper">
                      <div className="flex items-start gap-3" aria-current={voiceId === w.id ? "true" : undefined}>
                        <span className={`bubble h-9 w-9 ${g.urgent ? "bg-lime text-ink" : "bg-white text-sky-700"}`}>{g.urgent ? <AlertIcon /> : <PhoneIcon />}</span>
                        <div className="min-w-0 pt-1 [overflow-wrap:anywhere]">
                          <p className="font-body text-lg leading-relaxed">{paper || w.text}</p>
                          {paper && paper !== w.text && <p className="mt-1 font-body text-ink/75"><span className="font-semibold">In plain words:</span> {w.text}</p>}
                        </div>
                      </div>
                      <div className="pl-12"><SourceToggle ids={w.sources} /></div>
                    </Glow>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

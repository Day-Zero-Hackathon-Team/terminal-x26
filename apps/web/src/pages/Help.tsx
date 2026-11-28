import { useStore } from "../store";
import { PageHeader } from "../components/Layout";
import { Glow } from "../components/Glow";
import { SourceToggle } from "../components/Sources";
import { AlertIcon, PhoneIcon } from "../components/icons";
import type { Warning } from "../types";

const GROUPS: { action: Warning["action"]; title: string; who: string; dark: boolean }[] = [
  { action: "call_911", title: "Call 911 right away if you have:", who: "Call 911", dark: true },
  { action: "go_to_er", title: "Go to the emergency room if you have:", who: "Go to the nearest ER", dark: true },
  { action: "call_doctor", title: "Call your doctor if you have:", who: "Call your doctor’s office", dark: false },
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

      <a href="tel:911" className="mb-8 flex min-h-20 items-center justify-center gap-3 rounded-[1.5rem] bg-lime text-3xl font-bold text-ink shadow-lift ring-2 ring-ink hover:bg-white">
        <PhoneIcon className="h-8 w-8" /> Call 911
      </a>

      <div className="space-y-8">
        {GROUPS.map((g) => {
          const list = record.warnings.filter((w) => w.action === g.action);
          if (!list.length) return null;
          return (
            <section key={g.action} aria-labelledby={`${g.action}-h`} className={`rounded-[2rem] p-6 @3xl:p-8 ${g.dark ? "bg-ink text-white" : "card"}`}>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 id={`${g.action}-h`} className="h-display text-3xl @3xl:text-4xl">{g.title}</h2>
                {g.action === "call_doctor" ? (
                  <span className="font-semibold">{record.attending ? `${record.attending}${record.hospital ? `, ${record.hospital}` : ""}` : g.who}</span>
                ) : g.action === "call_911" ? (
                  <a href="tel:911" className="btn bg-lime text-ink hover:bg-white"><PhoneIcon /> {g.who}</a>
                ) : (
                  <span className="font-semibold text-lime">{g.who}</span>
                )}
              </div>
              <ul className={`mt-4 divide-y ${g.dark ? "divide-white/15" : "divide-sky-100"}`}>
                {list.map((w) => (
                  <Glow as="li" key={w.id} sources={w.sources} active={voiceId === w.id} dark={g.dark} className="-mx-2 rounded-2xl px-2 py-3">
                    <p className="flex gap-3 font-body text-xl leading-relaxed" aria-current={voiceId === w.id ? "true" : undefined}>
                      <span className={`mt-1 ${g.dark ? "text-lime" : "text-sky-900"}`}><AlertIcon /></span>
                      {w.text}
                    </p>
                    <div className="pl-8"><SourceToggle ids={w.sources} dark={g.dark} /></div>
                  </Glow>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

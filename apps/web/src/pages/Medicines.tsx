import { useStore } from "../store";
import { PageHeader } from "../components/Layout";
import { Glow } from "../components/Glow";
import { SourceToggle } from "../components/Sources";
import { ConflictTag, StatusTag } from "../components/Tags";
import { SLOTS } from "../lib/schedule";
import { AlertIcon, PillIcon } from "../components/icons";
import { cap } from "./Home";
import type { Med } from "../types";

const rank = (m: Med) => (m.conflict ? 0 : { new: 1, changed: 2, continued: 3, stopped: 4 }[m.status]);

const recordWord: Record<NonNullable<Med["recordStatus"]>, string> = {
  same: "Same as before",
  new: "New",
  changed: "Changed",
  stopped: "Stopped",
  not_in_record: "Not in your record",
};

/** Dose as the hospital record has it, where we know it. */
function recordDose(m: Med) {
  if (m.conflict) return m.conflict.record;
  if (m.recordStatus === "same") return m.dose;
  if (m.recordStatus === "new" || m.recordStatus === "not_in_record") return "Not in your record";
  if (m.recordStatus === "changed") return m.note?.replace(/^was\s+/i, "") ?? "Different dose";
  if (m.recordStatus === "stopped") return "On record, now stopped";
  return "—";
}

export function Medicines() {
  const { record } = useStore();
  if (!record) return null;
  const meds = [...record.meds].sort((a, b) => rank(a) - rank(b));
  const conflicts = meds.filter((m) => m.conflict);
  return (
    <div>
      <PageHeader title="Your medicines" eyebrow={`${meds.filter((m) => m.status !== "stopped").length} to take`}>
        <p className="mt-3 font-body text-xl text-ink/75">What each one is for, and how it compares with your hospital record.</p>
      </PageHeader>

      {conflicts.length > 0 && (
        <p role="note" className="mb-8 flex items-start gap-3 rounded-2xl border-2 border-ink bg-lime p-5 font-body text-lg">
          <AlertIcon className="mt-1 shrink-0" />
          <span>
            <strong>Check with your care team.</strong>{" "}
            {conflicts.map((m) => `Your papers say ${cap(m.generic)} ${m.conflict!.paper}, but your hospital record says ${m.conflict!.record}.`).join(" ")}{" "}
            Please check before your next dose.
          </span>
        </p>
      )}

      <section aria-labelledby="cmp-h" className="mb-10">
        <h2 id="cmp-h" className="h-display mb-3 text-3xl @3xl:text-4xl">Compared with your hospital record</h2>
        <div className="card overflow-x-auto p-0">
          <table className="w-full min-w-[36rem] border-collapse text-left">
            <caption className="sr-only">Each medicine on your papers next to your hospital record</caption>
            <thead>
              <tr className="border-b border-sky-100 text-sm text-ink/75">
                <th scope="col" className="px-5 py-3 font-semibold">Medicine</th>
                <th scope="col" className="px-5 py-3 font-semibold">On your papers</th>
                <th scope="col" className="px-5 py-3 font-semibold">In your hospital record</th>
                <th scope="col" className="px-5 py-3 font-semibold">What changed</th>
              </tr>
            </thead>
            <tbody>
              {meds.map((m) => (
                <Glow as="tr" key={m.generic} sources={m.sources} className={`border-b border-sky-100 last:border-0 ${m.conflict ? "bg-lime/40" : ""}`}>
                  <th scope="row" className="px-5 py-4 text-lg font-semibold">{cap(m.generic)}<span className="block text-sm font-normal text-ink/75">{m.name}</span></th>
                  <td className="px-5 py-4 font-body text-lg">{m.status === "stopped" ? "Stop taking" : m.dose || "—"}</td>
                  <td className="px-5 py-4 font-body text-lg">{recordDose(m)}</td>
                  <td className="px-5 py-4">
                    <div className="flex flex-wrap gap-2">
                      {m.conflict && <ConflictTag />}
                      <StatusTag status={m.status} />
                      {m.recordStatus && !m.conflict && m.recordStatus !== statusAsRecord(m.status) && (
                        <span className="text-sm text-ink/75">Record: {recordWord[m.recordStatus]}</span>
                      )}
                    </div>
                  </td>
                </Glow>
              ))}
              {record.recordOnlyMeds.map((r) => (
                <Glow as="tr" key={`rec-${r.generic}`} sources={r.sources} className="border-b border-sky-100 last:border-0">
                  <th scope="row" className="px-5 py-4 text-lg font-semibold">{cap(r.generic)}</th>
                  <td className="px-5 py-4 font-body text-lg">Not on your papers</td>
                  <td className="px-5 py-4 font-body text-lg">{r.dose ?? "On record"}</td>
                  <td className="px-5 py-4"><span className="inline-flex items-center gap-1 rounded-full border border-ink bg-lime px-3 py-1 text-sm font-semibold"><AlertIcon /> Ask if you should keep taking it</span></td>
                </Glow>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="each-h">
        <h2 id="each-h" className="h-display mb-3 text-3xl @3xl:text-4xl">Each medicine</h2>
        <div className="grid gap-3">{meds.map((m) => <MedCard key={m.generic} med={m} />)}</div>
      </section>
    </div>
  );
}

const statusAsRecord = (s: Med["status"]) => (s === "continued" ? "same" : s);

export function MedCard({ med }: { med: Med }) {
  const stopped = med.status === "stopped";
  const when = SLOTS.filter((s) => med.times.includes(s.slot)).map((s) => s.label.toLowerCase());
  return (
    <Glow sources={med.sources} className={`card space-y-3 p-5 ${med.conflict ? "border-2 border-ink" : ""} ${stopped ? "bg-paper" : ""}`}>
      <div className="flex flex-wrap items-start gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${med.conflict ? "bg-lime text-ink" : "bg-sky-100 text-sky-700"}`}>
          {med.conflict ? <AlertIcon /> : <PillIcon />}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className={`text-2xl font-bold ${stopped ? "line-through decoration-2" : ""}`}>{cap(med.generic)}</h3>
          <p className="text-ink/75">
            {med.name !== med.generic && med.name}
            {med.dose && ` · ${med.dose}`}
            {when.length > 0 && ` · ${when.join(" + ")}`}
            {med.note && ` · ${med.note}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {med.conflict && <ConflictTag />}
          <StatusTag status={med.status} />
        </div>
      </div>
      <p className="font-body text-lg leading-relaxed">{med.plain}</p>
      {med.keyWarning && <p className="flex gap-2 font-body leading-relaxed"><AlertIcon className="mt-1 shrink-0 text-sky-900" /> {med.keyWarning}</p>}
      <SourceToggle ids={med.sources} label="Details">
        {med.sideEffects.length > 0 && <p className="font-body"><span className="font-semibold">Common side effects:</span> {med.sideEffects.join(", ")}</p>}
      </SourceToggle>
    </Glow>
  );
}

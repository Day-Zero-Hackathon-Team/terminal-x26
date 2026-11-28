import { useEffect, useState } from "react";
import { useStore } from "../store";
import { SLOTS, isTaken, medsIn, nextDose, overdue, slotTime } from "../lib/schedule";
import { AlertIcon, CheckIcon, ClockIcon } from "../components/icons";
import type { Med, Slot } from "../types";

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const fmtLeft = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} m` : `${m} min`;
};

export function TodayView() {
  const { record, doses, adherence } = useStore();
  const now = useNow(15_000);
  if (!record) return null;
  const next = nextDose(record.meds, doses, now);
  const late = overdue(record.meds, doses, now);

  return (
    <div className="space-y-8">
      <header>
        <p className="label">{now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>
        <h1 className="h-display text-4xl">Today</h1>
      </header>

      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[1.4fr_1fr]">
        <section aria-label="Next dose" className="bg-sky-deep min-w-0 rounded-glass p-6 text-white shadow-lift @2xl:p-8">
          {next ? (
            <>
              <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.08em] text-lime">
                <ClockIcon /> Next · {next.label} · {next.at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                {next.at.getDate() !== now.getDate() && " tomorrow"}
              </p>
              <p className="mt-2 text-5xl font-semibold leading-none tracking-[-0.02em] tabular-nums @2xl:whitespace-nowrap @2xl:text-6xl" aria-live="off">in {fmtLeft(next.at.getTime() - now.getTime())}</p>
              <ul className="mt-6 flex flex-wrap gap-2">
                {next.meds.map((m) => (
                  <li key={m.generic} className="rounded-full bg-sky-500 px-4 py-2 font-medium">
                    {cap(m.generic)} {m.dose}{m.note === "with food" ? " · with food" : ""}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="h-display text-3xl text-white">All done for today.</p>
          )}
        </section>

        <section aria-label="Doses taken today" className="card flex flex-wrap items-center gap-6">
          <Ring taken={adherence.taken} due={adherence.due} />
          <div>
            <p className="text-xl font-semibold">Doses taken today</p>
            <p className="mt-1 font-body text-lg text-ink/75">
              {adherence.due - adherence.taken === 0 ? "Everything is done." : `${adherence.due - adherence.taken} still to take.`}
            </p>
            <p className="mt-2 text-sm text-ink/75">Tap a medicine below, or tell VoiceOS “I just took my…”.</p>
          </div>
        </section>
      </div>

      {late.length > 0 && (
        <p role="status" className="flex items-start gap-3 rounded-2xl bg-lime px-4 py-3">
          <AlertIcon className="mt-1 shrink-0" />
          <span>
            Not logged yet: {late.map(({ med, slot }) => `${med.generic} (${slot.label.toLowerCase()})`).join(", ")}.
            If you took them, tap to mark them. If you missed a dose, check your papers or ask your care team.
          </span>
        </p>
      )}

      <section aria-labelledby="sched-h" className="card p-6 @3xl:p-7">
        <h2 id="sched-h" className="h-display mb-4 text-2xl">Your schedule</h2>
        <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @6xl:grid-cols-5">
          {SLOTS.map((s) => (
            <SlotColumn key={s.slot} slot={s.slot} label={s.label} hour={s.hour}
              meds={medsIn(record.meds, s.slot)} current={next?.slot === s.slot} />
          ))}
        </div>
      </section>
    </div>
  );
}

function SlotColumn({ slot, label, hour, meds, current }: { slot: Slot; label: string; hour?: number; meds: Med[]; current: boolean }) {
  const { doses, logDose } = useStore();
  const prn = slot === "as_needed";
  return (
    <div className={`flex min-w-0 flex-col gap-3 rounded-3xl p-4 ${current ? "bg-sky-100 ring-2 ring-sky-700" : "bg-paper"}`}>
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-xl font-bold">{label}</span>
        {hour !== undefined && <span className="text-ink/75">{slotTime(hour)}</span>}
      </p>
      {meds.length === 0 && <p className="font-body text-ink/75">Nothing to take.</p>}
      {meds.map((m) => {
        const log = !prn ? isTaken(doses, m.generic, slot) : undefined;
        if (prn) {
          return (
            <div key={m.generic} className="rounded-2xl border border-sky-300 bg-white p-3">
              <p className="font-semibold">{cap(m.generic)} {m.dose}</p>
              <p className="font-body text-ink/75">{m.plain}</p>
              {m.keyWarning && <p className="mt-1 font-body text-sm font-semibold">{m.keyWarning}</p>}
            </div>
          );
        }
        return (
          <button key={m.generic} type="button" onClick={() => !log && logDose(m.generic, slot)} aria-pressed={!!log}
            aria-label={`${m.generic} ${m.dose}, ${label}: ${log ? "taken" : "not taken yet, mark as taken"}`}
            className={`flex min-h-16 items-center gap-3 rounded-2xl border p-3 text-left ${log ? "border-sky-900 bg-white" : "border-sky-300 bg-white hover:bg-sky-100"}`}>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${log ? "bg-sky-900 text-white" : "border-2 border-ink/50"}`}>
              {log && <CheckIcon />}
            </span>
            <span className="min-w-0">
              <span className="block font-semibold [overflow-wrap:anywhere]">{cap(m.generic)} {m.dose}</span>
              <span className="block text-sm text-ink/75">
                {log ? `Taken ${new Date(log.takenAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : m.note ?? "Not yet"}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function Ring({ taken, due }: { taken: number; due: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const pct = due ? taken / due : 0;
  return (
    <div className="relative h-36 w-36 shrink-0" role="img" aria-label={`${taken} of ${due} doses taken`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#E3EBFD" strokeWidth="12" />
        <circle cx="60" cy="60" r={r} fill="none" stroke="#2457DB" strokeWidth="12" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} className="transition-[stroke-dashoffset] duration-700" />
      </svg>
      <span className="h-display absolute inset-0 grid place-items-center text-3xl tabular-nums">{taken}/{due}</span>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { PageHeader } from "../components/Layout";
import { AskBar } from "../components/AskBar";
import { SLOTS, isTaken, medsIn, nextDose, overdue, slotTime } from "../lib/schedule";
import { AlertIcon, CheckIcon, ClockIcon } from "../components/icons";
import { ART } from "../lib/art";
import type { Med, Slot } from "../types";
import { revealDelay, useScrollReveal } from "../lib/reveal";

function useNow(ms = 15_000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtLeft = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(m / 60);
  return h ? `${h} h ${m % 60} m` : `${m} min`;
};

export function Home() {
  const { record, doses, adherence, doseError } = useStore();
  const now = useNow();
  const revealRef = useScrollReveal([!!record]);
  if (!record) return null;
  const next = nextDose(record.meds, doses, now);
  const late = overdue(record.meds, doses, now);
  const first = record.patient.name.split(" ")[0];
  const hour = now.getHours();

  return (
    <div ref={revealRef}>
      <PageHeader title={`Good ${hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}, ${first}`}
        eyebrow={now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })} />

      <div data-reveal className="mb-6"><AskBar /></div>

      <div className="grid grid-cols-1 gap-4 @4xl:grid-cols-[1.4fr_1fr]">
        <section data-reveal="scale" style={{ ...revealDelay(1), backgroundImage: `linear-gradient(158deg, rgba(10,53,184,.92), rgba(36,87,219,.7) 50%, rgba(91,131,234,.35)), url(${ART.sky})` }} aria-label="Up next" className="min-w-0 rounded-glass bg-sky-900 bg-cover bg-left-top p-6 text-white shadow-lift @3xl:p-8">
          {next ? (
            <>
              <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.08em] text-lime">
                <ClockIcon /> Up next · {next.label} · {next.at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}
                {next.at.getDate() !== now.getDate() && " tomorrow"}
              </p>
              <p className="mt-2 text-5xl font-semibold leading-none tracking-[-0.02em] tabular-nums @2xl:whitespace-nowrap @2xl:text-6xl" aria-live="off">in {fmtLeft(next.at.getTime() - now.getTime())}</p>
              <ul className="mt-6 flex flex-wrap gap-2">
                {next.meds.map((m) => (
                  <li key={m.generic} className="rounded-full bg-sky-900/60 px-4 py-2 font-medium">
                    {cap(m.generic)} {m.dose}{m.note === "with food" ? " · with food" : ""}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="h-display text-3xl text-white">All done for today.</p>
          )}
        </section>

        <section data-reveal="scale" style={revealDelay(2)} aria-label="Doses taken today" className="card flex flex-wrap items-center gap-6">
          <Ring taken={adherence.taken} due={adherence.due} />
          <div>
            <p className="text-xl font-semibold">Doses taken today</p>
            <p className="mt-1 font-body text-lg text-ink/75">
              {adherence.due - adherence.taken === 0 ? "Everything is done." : `${adherence.due - adherence.taken} still to take.`}
            </p>
          </div>
        </section>
      </div>

      <nav aria-label="Shortcuts" className="my-8 grid grid-cols-2 gap-3 @3xl:grid-cols-4">
        {[
          { to: "/summary", label: "Your summary", img: ART.scan },
          { to: "/medicines", label: "Medicines", img: ART.pills },
          { to: "/ask", label: "Ask your papers", img: ART.desk },
        ].map((s, i) => (
          <Link key={s.to} to={s.to} data-reveal style={revealDelay(i, 70)}
            className="group overflow-hidden rounded-3xl bg-white text-lg font-semibold shadow-glass ring-sky-700 hover:ring-2">
            <img src={s.img} alt="" aria-hidden="true" className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-105" />
            <span className="block px-4 py-3">{s.label}</span>
          </Link>
        ))}
        <Link to="/help" data-reveal style={revealDelay(3, 70)} className="flex flex-col justify-between gap-3 rounded-3xl bg-ink p-4 text-lg font-semibold text-white shadow-glass hover:bg-sky-900">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-lime text-ink"><AlertIcon /></span>
          <span>Get help<span className="block font-body text-base font-normal text-white/80">When to call 911</span></span>
        </Link>
      </nav>

      {doseError && (
        <p role="alert" className="mb-6 flex items-start gap-3 rounded-2xl border border-ink bg-lime px-4 py-3 font-body">
          <AlertIcon className="mt-1 shrink-0" /> <span>{doseError}</span>
        </p>
      )}

      {late.length > 0 && (
        <p data-reveal role="status" className="mb-6 flex items-start gap-3 rounded-2xl bg-lime px-4 py-3">
          <AlertIcon className="mt-1 shrink-0" />
          <span>
            <strong>Not logged yet:</strong> {late.map(({ med }) => cap(med.generic)).filter((g, i, a) => a.indexOf(g) === i).join(", ")}.
            Took them? Tap below.
          </span>
        </p>
      )}

      <section data-reveal aria-labelledby="sched-h" className="card p-6 @3xl:p-7">
        <h2 id="sched-h" className="h-display mb-4 text-2xl">Your schedule</h2>
        <div className="grid grid-cols-1 gap-3 @2xl:grid-cols-2 @6xl:grid-cols-5">
          {SLOTS.map((s, i) => (
            <SlotColumn key={s.slot} index={i} slot={s.slot} label={s.label} hour={s.hour}
              meds={medsIn(record.meds, s.slot)} current={next?.slot === s.slot} />
          ))}
        </div>
      </section>
    </div>
  );
}

function SlotColumn({ index, slot, label, hour, meds, current }: { index: number; slot: Slot; label: string; hour?: number; meds: Med[]; current: boolean }) {
  const { doses, logDose } = useStore();
  const prn = slot === "as_needed";
  return (
    <div data-reveal style={revealDelay(index, 90)} className={`flex min-w-0 flex-col gap-3 rounded-3xl p-4 ${current ? "bg-sky-100 ring-2 ring-sky-700" : "bg-paper"}`}>
      <p className="flex items-baseline justify-between gap-2">
        <span className="text-xl font-bold">{label}</span>
        {hour !== undefined && <span className="text-ink/75">{slotTime(hour)}</span>}
      </p>
      {meds.length === 0 && <p className="font-body text-ink/75">Nothing to take.</p>}
      {meds.map((m) => {
        if (prn) {
          return (
            <div key={m.generic} className="rounded-2xl border border-sky-300 bg-white p-3">
              <p className="font-semibold">{cap(m.generic)} {m.dose}</p>
              <p className="font-body text-ink/75">{m.plain}</p>
              {m.keyWarning && <p className="mt-1 font-body text-sm font-semibold">{m.keyWarning}</p>}
            </div>
          );
        }
        const log = isTaken(doses, m.generic, slot);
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

export function Ring({ taken, due, size = "h-36 w-36" }: { taken: number; due: number; size?: string }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const pct = due ? taken / due : 0;
  // Start empty and fill to the real value once mounted, so the ring sweeps in.
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setFilled(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div className={`relative shrink-0 ${size}`} role="img" aria-label={`${taken} of ${due} doses taken`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" stroke="#E3EBFD" strokeWidth="12" />
        <circle cx="60" cy="60" r={r} fill="none" stroke="#2457DB" strokeWidth="12" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={filled ? c * (1 - pct) : c} className="transition-[stroke-dashoffset] duration-1000 ease-out" />
      </svg>
      <span className="absolute inset-0 grid place-items-center text-3xl font-semibold tabular-nums">{taken}/{due}</span>
    </div>
  );
}

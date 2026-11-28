import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { CheckIcon, HaloMark, MicIcon, VoiceOSMark } from "../components/icons";
import { revealDelay, useScrollReveal } from "../lib/reveal";

/** Landing hero for the video (BUILD_PLAN §8, "if someone finishes early"). */
export function Landing() {
  const { record } = useStore();
  const revealRef = useScrollReveal();
  useEffect(() => {
    document.title = "Halo · your discharge papers, spoken plainly";
  }, []);
  return (
    <div ref={revealRef} className="min-h-screen bg-paper p-3 sm:p-5">
      <div className="relative flex min-h-[calc(100vh-2.5rem)] flex-col overflow-hidden rounded-[2rem] bg-gradient-to-b from-sky-900 via-sky-700 to-sky-300 text-white">
        <div data-reveal="fade" style={revealDelay(0, 0, 300)} className="pointer-events-none absolute -right-24 top-24">
          <HaloMark className="h-[28rem] w-[40rem] animate-drift text-white/10" />
        </div>
        <header data-reveal="fade" className="flex flex-wrap items-center justify-between gap-4 px-6 py-5 sm:px-10">
          <span className="flex items-center gap-2">
            <HaloMark className="h-7 w-10 text-lime" />
            <span className="h-display text-4xl leading-none">halo</span>
          </span>
          <Link to={record ? "/home" : "/add"} className="btn bg-white text-ink hover:bg-lime">{record ? "Open Halo" : "Try it"}</Link>
        </header>

        <main className="relative flex flex-1 flex-col justify-center px-6 pb-10 sm:px-10">
          <p data-reveal style={revealDelay(0, 0, 100)} className="inline-flex w-fit items-center gap-2 rounded-full border border-white/70 px-4 py-2 font-medium">
            <span className="h-2.5 w-2.5 rounded-full bg-lime" /> Works with <VoiceOSMark className="text-lg" />
          </p>
          <h1 className="h-display mt-6 text-[clamp(3.5rem,11vw,10rem)] leading-[0.85] tracking-tight">
            <span data-reveal className="block" style={revealDelay(0, 0, 200)}>Going home,</span>
            <em data-reveal className="block text-ink" style={revealDelay(0, 0, 340)}>made clear.</em>
          </h1>
          <p data-reveal style={revealDelay(0, 0, 480)} className="mt-8 max-w-2xl font-body text-2xl leading-relaxed">
            Photograph your hospital discharge papers. Halo turns them into plain words you can read, hear and ask about,
            and every answer points to the line it came from.
          </p>
          <div data-reveal style={revealDelay(0, 0, 600)} className="mt-10 flex flex-wrap gap-3">
            <Link to="/add" className="btn min-h-14 bg-ink px-8 text-lg text-white hover:bg-sky-900">Add your papers</Link>
            {record && <Link to="/summary" className="btn min-h-14 border border-white bg-white/10 px-8 text-lg hover:bg-white/20">See the summary</Link>}
          </div>
        </main>

        <ul className="relative grid gap-3 px-6 pb-8 sm:px-10 md:grid-cols-3">
          {[
            ["Plain words", "Grade-6 summary, read aloud with each word highlighted."],
            ["Checked twice", "Doses compared with your papers and your hospital record."],
            ["Hands-free", "Ask VoiceOS what's due, what a pill is for, or when to get help."],
          ].map(([t, d], i) => (
            <li key={t} data-reveal="scale" style={revealDelay(i, 120, 200)} className="rounded-3xl bg-white/90 p-5 text-ink backdrop-blur">
              <span className="mb-3 grid h-10 w-10 place-items-center rounded-full bg-lime">{i === 2 ? <MicIcon /> : <CheckIcon />}</span>
              <p className="text-xl font-semibold">{t}</p>
              <p className="mt-1 font-body text-ink/75">{d}</p>
            </li>
          ))}
        </ul>
      </div>
      <p data-reveal="fade" className="px-3 py-4 text-sm text-ink/75">Prototype, not medical advice. Follow your care team. Synthetic patients only.</p>
    </div>
  );
}

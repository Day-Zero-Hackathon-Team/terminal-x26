import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { HaloMark, MicIcon, VoiceOSMark } from "../components/icons";
import { revealDelay, useScrollReveal } from "../lib/reveal";
import { ART } from "../lib/art";

const STEPS = [
  { img: ART.scan, title: "Snap your papers", text: "A photo of each page, or paste the text." },
  { img: ART.pills, title: "Every medicine, plainly", text: "New, changed or stopped, checked against your record." },
  { img: ART.steps, title: "Checked line by line", text: "Every sentence points back to your papers." },
];

const ASK = ["What's due tonight?", "What's furosemide for?", "I gained 3 pounds. Is that bad?"];

/** Landing hero for the video (BUILD_PLAN §8, "if someone finishes early"). */
export function Landing() {
  const { record } = useStore();
  const revealRef = useScrollReveal();
  useEffect(() => {
    document.title = "Halo · your discharge papers, spoken plainly";
  }, []);
  const start = record ? "/home" : "/add";
  return (
    <div ref={revealRef} className="min-h-screen bg-paper p-3 sm:p-5">
      {/* Hero */}
      <section className="relative flex min-h-[calc(100vh-2.5rem)] flex-col overflow-hidden rounded-[2rem] bg-sky-700 bg-cover bg-center text-white"
        style={{ backgroundImage: `linear-gradient(170deg, rgba(10,53,184,.55), rgba(10,53,184,.35) 60%, rgba(13,23,71,.35)), url(${ART.sky})` }}>
        <header data-reveal="fade" className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-6 py-5 sm:px-10">
          <span className="flex items-center gap-2">
            <HaloMark className="h-7 w-10 text-lime" />
            <span className="font-brand text-4xl leading-none">halo</span>
          </span>
          <Link to={start} className="btn bg-white text-ink hover:bg-lime">{record ? "Open Halo" : "Try it"}</Link>
        </header>

        <div className="relative z-10 grid flex-1 items-center gap-10 px-6 pb-12 sm:px-10 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <p data-reveal style={revealDelay(0, 0, 100)} className="inline-flex w-fit items-center gap-2 rounded-full border border-white/70 bg-white/10 px-4 py-2 font-medium backdrop-blur">
              <span className="h-2.5 w-2.5 rounded-full bg-lime" /> Works with <VoiceOSMark className="text-lg" />
            </p>
            <h1 className="h-display mt-6 text-[clamp(3rem,8vw,7rem)] leading-[0.95] text-white">
              <span data-reveal className="block" style={revealDelay(0, 0, 200)}>Going home,</span>
              <span data-reveal className="block text-lime" style={revealDelay(0, 0, 340)}>made clear.</span>
            </h1>
            <p data-reveal style={revealDelay(0, 0, 480)} className="mt-6 max-w-xl text-2xl font-medium text-white/95">Your discharge papers, spoken plainly.</p>
            <div data-reveal style={revealDelay(0, 0, 600)} className="mt-10 flex flex-wrap gap-3">
              <Link to="/add" className="btn-ink min-h-14 px-8 text-lg">Add your papers</Link>
              {record && <Link to="/summary" className="btn min-h-14 border border-white bg-white/10 px-8 text-lg backdrop-blur hover:bg-white/20">See the summary</Link>}
            </div>
          </div>
          <div data-reveal="scale" style={revealDelay(0, 0, 400)} className="hidden lg:block">
            <img src={ART.orbit} alt="" aria-hidden="true"
              className="mx-auto w-full max-w-md rotate-3 rounded-[2.5rem] shadow-lift ring-1 ring-white/40 motion-safe:animate-float" />
          </div>
        </div>
      </section>

      {/* How it works: pictures first, one line each */}
      <section aria-labelledby="how-h" className="mx-auto max-w-6xl px-3 py-20 sm:px-6">
        <p data-reveal="fade" className="label text-center">How it works</p>
        <h2 data-reveal id="how-h" className="h-display mt-2 text-center text-4xl sm:text-5xl">Three steps. No jargon.</h2>
        <ol className="mt-12 grid gap-5 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.title} data-reveal="scale" style={revealDelay(i, 120)} className="overflow-hidden rounded-card border border-sky-100 bg-white shadow-glass">
              <img src={s.img} alt="" aria-hidden="true" className="aspect-[4/3] w-full object-cover" loading="lazy" />
              <div className="p-5">
                <p className="flex items-center gap-3 text-xl font-semibold">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-lime text-base font-bold">{i + 1}</span>
                  {s.title}
                </p>
                <p className="mt-2 font-body text-ink/75">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {/* Voice band */}
      <section data-reveal aria-labelledby="voice-h" className="relative mx-auto max-w-6xl overflow-hidden rounded-[2rem]">
        <img src={ART.desk} alt="" aria-hidden="true" className="absolute inset-0 h-full w-full object-cover" loading="lazy" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink/85 via-ink/60 to-transparent" />
        <div className="relative max-w-xl p-8 text-white sm:p-12">
          <p className="inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.08em] text-lime"><MicIcon /> Just ask</p>
          <h2 id="voice-h" className="h-display mt-3 text-4xl leading-tight text-white sm:text-5xl">Ask out loud.<br /><span className="text-lime">Hear it back.</span></h2>
          <ul className="mt-8 flex flex-col items-start gap-2">
            {ASK.map((q) => (
              <li key={q} className="rounded-full border border-white/30 bg-white/15 px-4 py-2 text-lg backdrop-blur">“{q}”</li>
            ))}
          </ul>
          <Link to={start} className="btn mt-8 min-h-14 bg-lime px-8 text-lg text-ink hover:bg-white">Get started</Link>
        </div>
      </section>

      <p data-reveal="fade" className="mx-auto max-w-6xl px-3 py-6 text-sm text-ink/75">Prototype, not medical advice. Follow your care team. Synthetic patients only.</p>
    </div>
  );
}

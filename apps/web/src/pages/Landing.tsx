import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { CheckIcon, HaloMark, MicIcon, SpeakerIcon, VoiceOSMark } from "../components/icons";
import { CountUp } from "../components/CountUp";
import { revealDelay, useScrollReveal } from "../lib/reveal";
import { ART } from "../lib/art";
import { HeroIntro, useHeroIntro } from "../components/HeroIntro";

const STEPS = [
  { img: ART.scan, title: "Snap your papers", text: "A photo of each page, or paste the text." },
  { img: ART.pills, title: "Every medicine, plainly", text: "New, changed or stopped, checked against your record." },
  { img: ART.steps, title: "Checked line by line", text: "Every sentence points back to your papers." },
];

/** Real studies; keep the wording close to what they measured. */
const STATS = [
  { value: <CountUp to={72} suffix="%" />, text: "of patients couldn’t name all their medicines when they left hospital.", src: "Makaryus & Friedman, Mayo Clinic Proceedings, 2005 (43 patients)" },
  { value: <CountUp to={19} suffix="%" />, text: "had a medical problem after going home. Most were caused by medicines.", src: "Forster et al., Annals of Internal Medicine, 2003" },
  { value: <>1 in <CountUp to={5} ms={900} /></>, text: "Medicare patients were back in hospital within 30 days.", src: "Jencks et al., New England Journal of Medicine, 2009" },
];

/** Lines like the ones on real discharge papers → what Halo says instead. */
const JARGON = [
  { paper: "Furosemide 40 mg PO BID", plain: "Water pill. 40 mg, morning and evening." },
  { paper: "Return to ED if wt gain > 2 lb/day", plain: "Gained over 2 lb in a day? Call 911." },
  { paper: "Avoid NSAIDs", plain: "Don’t take ibuprofen or naproxen." },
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
  // First visit this session: the hero plays the brand intro, then cross-fades into the content below.
  const intro = useHeroIntro();
  const content = `transition-opacity duration-700 ease-out ${intro.phase === "playing" ? "opacity-0" : "opacity-100"}`;
  return (
    <div ref={revealRef} className="min-h-screen bg-paper p-3 sm:p-5">
      {/* Hero */}
      <section className="relative flex min-h-[calc(100vh-2.5rem)] flex-col overflow-hidden rounded-[2rem] bg-sky-700 bg-cover bg-center text-white"
        style={{ backgroundImage: `linear-gradient(170deg, rgba(10,53,184,.55), rgba(10,53,184,.35) 60%, rgba(13,23,71,.35)), url(${ART.sky})` }}>
        <HeroIntro phase={intro.phase} onFinish={intro.finish} />
        <div className={`relative z-10 flex flex-1 flex-col ${content}`}>
        <header data-reveal="fade" className="relative z-10 flex flex-wrap items-center justify-between gap-4 px-6 py-5 sm:px-10">
          <span className="flex items-center gap-2">
            <HaloMark className="h-7 w-10 text-lime" />
            <span className="font-brand text-4xl leading-none">halo</span>
          </span>
          <Link to={start} className="btn bg-white text-ink hover:bg-lime">{record ? "Open Halo" : "Try it"}</Link>
        </header>

        <div className="relative z-10 grid flex-1 items-center gap-10 px-6 pb-12 sm:px-10 lg:grid-cols-[1.3fr_1fr]">
          <div>
            <p data-reveal style={revealDelay(0, 0, 100)} className="inline-flex w-fit max-w-full flex-wrap items-center gap-2 rounded-full border border-white/70 bg-white/10 px-4 py-2 font-medium backdrop-blur">
              <span className="h-2.5 w-2.5 rounded-full bg-lime" /> Works with <VoiceOSMark className="text-lg" />
            </p>
            {/* The floor is capped by the screen width too, so Larger text on a phone can't push the headline off-screen. */}
            <h1 className="h-display mt-6 text-[clamp(min(3rem,13vw),8vw,7rem)] leading-[0.95] text-white">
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
        </div>
      </section>

      {/* Why it matters: the problem in three numbers, then the fix in three lines. */}
      <section aria-labelledby="why-h" className="mx-auto max-w-6xl px-3 pt-20 sm:px-6">
        <div data-reveal>
          <p className="label">Why it matters</p>
          <h2 id="why-h" className="h-display mt-2 max-w-5xl text-[clamp(2.5rem,6vw,4.5rem)] leading-[1.02]">
            Going home is the <span className="marker px-1 sm:whitespace-nowrap">risky part.</span>
          </h2>
          <p className="mt-4 max-w-2xl text-xl text-ink/75">Discharge papers arrive full of jargon, on a day you’re tired, worried and starting new medicines.</p>
        </div>

        <ul className="mt-10 grid grid-cols-1 gap-3 rounded-[2rem] bg-ink p-3 md:grid-cols-3">
          {STATS.map((s, i) => (
            <li key={s.src} data-reveal="scale" style={revealDelay(i, 140)} className="min-w-0 rounded-3xl bg-white/[.06] p-6 ring-1 ring-white/10">
              <p className="bg-gradient-to-br from-lime to-white bg-clip-text text-[clamp(3.5rem,7vw,5.5rem)] font-extrabold leading-none tracking-[-0.04em] text-transparent">{s.value}</p>
              <p className="mt-3 text-lg font-medium leading-snug text-white">{s.text}</p>
              <p className="mt-3 text-xs text-white/55">{s.src}</p>
            </li>
          ))}
        </ul>

        <div className="mt-10 grid grid-cols-1 items-center gap-8 lg:grid-cols-[1fr_1.4fr]">
          <div data-reveal>
            <h3 className="h-display text-3xl leading-tight sm:text-4xl">Halo says it <span className="text-sky-700">the way you’d say it.</span></h3>
            <ul className="mt-5 space-y-2 text-lg">
              {[
                [CheckIcon, "Plain words, not medical jargon"],
                [SpeakerIcon, "Read aloud, or just ask VoiceOS"],
                [CheckIcon, "Every line checked against your papers"],
              ].map(([I, t], i) => {
                const Icon = I as typeof CheckIcon;
                return (
                  <li key={i} className="flex items-center gap-3">
                    <span className="bubble h-9 w-9 bg-lime text-ink"><Icon /></span>{t as string}
                  </li>
                );
              })}
            </ul>
          </div>
          <ol className="min-w-0 space-y-3" aria-label="Examples: what the papers say, and what Halo says">
            {JARGON.map((j, i) => (
              <li key={j.paper} data-reveal style={{ ...revealDelay(i, 160), ["--strike-delay" as string]: `${0.35 + i * 0.16}s`, ["--plain-delay" as string]: `${0.8 + i * 0.16}s` }}
                className="grid items-center gap-2 rounded-3xl bg-white p-4 shadow-glass ring-1 ring-sky-100 sm:grid-cols-[1fr_auto_1.15fr] sm:gap-4 sm:p-5">
                <p className="min-w-0">
                  <span className="sr-only">Your papers say: </span>
                  <span className="strike font-mono text-[0.95rem] text-ink/55">{j.paper}</span>
                </p>
                <span aria-hidden="true" className="hidden text-2xl text-sky-500 sm:block">→</span>
                <p className="plain-in min-w-0 text-lg font-semibold leading-snug">
                  <span className="sr-only">Halo says: </span>{j.plain}
                </p>
              </li>
            ))}
          </ol>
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

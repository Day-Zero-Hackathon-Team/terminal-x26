import { useEffect, useState } from "react";
import { useStore } from "../store";
import { api } from "../lib/api";
import { CheckIcon, DocIcon, HaloMark, UploadIcon, VoiceOSMark } from "../components/icons";
import type { ProgressStep } from "../types";

type Tab = "sample" | "paste" | "photo";
const FALLBACK_SAMPLES = [{ id: "dev-heart-failure", title: "Heart failure · synthetic patient" }];

export function LoadView() {
  const { load, loadError, offline } = useStore();
  const [tab, setTab] = useState<Tab>("sample");
  const [samples, setSamples] = useState(FALLBACK_SAMPLES);
  const [sample, setSample] = useState(FALLBACK_SAMPLES[0].id);
  const [text, setText] = useState("");
  const [images, setImages] = useState<string[]>([]);

  useEffect(() => {
    if (offline) return;
    api.getSamples().then((s) => {
      if (s.length) {
        setSamples(s);
        setSample(s[0].id);
      }
    }).catch(() => {});
  }, [offline]);

  const onFiles = async (files: FileList | null) => {
    if (!files) return;
    const read = (f: File) => new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result));
      r.onerror = rej;
      r.readAsDataURL(f);
    });
    setImages(await Promise.all([...files].map(read)));
  };

  const ready = tab === "sample" ? !!sample : tab === "paste" ? text.trim().length > 40 : images.length > 0;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;
    load(tab === "sample" ? { sample } : tab === "paste" ? { text } : { images });
  };

  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-6 py-10 @4xl:grid-cols-[1.1fr_1fr] @4xl:items-start">
      <Intro />
      <form onSubmit={submit} className="card space-y-5 p-6 @4xl:p-8">
        <h2 className="h-display text-4xl">Load your papers</h2>

        <div role="tablist" aria-label="How to load" className="flex rounded-full bg-sky-100 p-1">
          {([["sample", "Use a sample"], ["paste", "Paste text"], ["photo", "Take a photo"]] as const).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`min-h-11 flex-1 whitespace-nowrap rounded-full px-2 text-base font-semibold ${tab === k ? "bg-white shadow-sm" : "text-ink/75 hover:text-ink"}`}>
              {l}
            </button>
          ))}
        </div>

        {tab === "sample" && (
          <fieldset className="space-y-3">
            <legend className="sr-only">Pick a sample</legend>
            {samples.map((s) => (
              <label key={s.id} className={`flex min-h-14 cursor-pointer items-center gap-4 rounded-2xl border p-4 ${sample === s.id ? "border-2 border-sky-700 bg-sky-100" : "border-sky-300 bg-white hover:bg-sky-100/50"}`}>
                <input type="radio" name="sample" value={s.id} checked={sample === s.id} onChange={() => setSample(s.id)} className="h-5 w-5 accent-sky-700" />
                <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-sky-700"><DocIcon /></span>
                <span className="text-lg font-semibold">{s.title}</span>
              </label>
            ))}
            <p className="text-sm text-ink/75">Synthetic patients only.</p>
          </fieldset>
        )}

        {tab === "paste" && (
          <label className="block">
            <span className="label">Discharge sheet text</span>
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={10}
              placeholder="Paste the whole discharge summary here…"
              className="mt-2 w-full rounded-2xl border border-sky-300 bg-paper p-4 font-mono text-base focus:border-sky-700 focus:outline-none" />
          </label>
        )}

        {tab === "photo" && (
          <label className="flex min-h-40 cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-sky-300 bg-paper p-6 text-center hover:bg-sky-100/50">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-sky-100 text-sky-700"><UploadIcon /></span>
            <span className="text-lg font-semibold">{images.length ? `${images.length} page${images.length > 1 ? "s" : ""} ready` : "Choose photos of each page"}</span>
            <span className="text-sm text-ink/75">One photo per page, in order. Experimental.</span>
            <input type="file" accept="image/*" capture="environment" multiple className="sr-only" onChange={(e) => onFiles(e.target.files)} />
          </label>
        )}

        {loadError && (
          <p role="alert" className="rounded-2xl border border-ink bg-lime p-4 font-body">
            We couldn’t read those papers ({loadError}). Try again, or use a sample.
          </p>
        )}

        <button type="submit" disabled={!ready} className="btn-primary min-h-14 w-full text-lg disabled:cursor-not-allowed disabled:opacity-50">
          Load my papers
        </button>
      </form>
    </div>
  );
}

function Intro() {
  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-b from-sky-900 via-sky-700 to-sky-500 p-10 text-white shadow-lift">
      <HaloMark className="absolute -right-16 -top-10 h-72 w-96 text-white/15" />
      <p className="flex items-center gap-1.5 text-sm font-semibold uppercase tracking-[0.08em] text-lime">Works with <VoiceOSMark className="text-lg normal-case tracking-normal" /></p>
      <h1 className="h-display mt-4 text-6xl leading-[0.95] lg:text-7xl">Going home,<br /><em>made clear.</em></h1>
      <p className="mt-6 max-w-md font-body text-xl leading-relaxed text-white">
        Load your discharge papers, then just ask out loud. Every answer points to the line it came from.
      </p>
    </div>
  );
}

const STEPS: { step: ProgressStep; title: string; detail: string }[] = [
  { step: "reading", title: "Reading", detail: "Numbering every line on every page" },
  { step: "extracting", title: "Finding what matters", detail: "Medicines, warning signs, follow-ups, home care" },
  { step: "checking", title: "Checking", detail: "Every item linked to a line, every dose copied exactly" },
];

export function ProgressView() {
  const { loading } = useStore();
  const at = STEPS.findIndex((s) => s.step === loading?.step);
  return (
    <div className="mx-auto max-w-2xl px-6 py-16">
      <div className="card space-y-6 p-10" role="status" aria-live="polite">
        <p className="label text-sky-700">Reading your papers</p>
        <h1 className="h-display text-5xl">This takes about 15 seconds.</h1>
        <ol className="space-y-3">
          {STEPS.map((s, i) => {
            const state = i < at ? "done" : i === at ? "active" : "todo";
            return (
              <li key={s.step} className={`flex items-center gap-4 rounded-2xl p-4 ${state === "active" ? "bg-sky-100" : ""}`}>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-full ${state === "done" ? "bg-sky-900 text-white" : state === "active" ? "border-[3px] border-sky-700 border-t-transparent motion-safe:animate-spin" : "border-2 border-ink/40"}`}>
                  {state === "done" && <CheckIcon />}
                </span>
                <span>
                  <span className="block text-lg font-bold">{s.title}{state === "done" && <span className="sr-only"> (done)</span>}</span>
                  <span className="block text-ink/75">{state === "active" && loading?.detail ? loading.detail : s.detail}</span>
                </span>
              </li>
            );
          })}
        </ol>
        <div className="h-2.5 overflow-hidden rounded-full bg-sky-100">
          <div className="h-full rounded-full bg-sky-700 transition-all" style={{ width: `${((at + 1) / STEPS.length) * 100}%` }} />
        </div>
        <div className="rounded-2xl bg-lime p-5">
          <p className="text-sm font-semibold">When it’s ready, try saying</p>
          <p className="h-display text-2xl italic">“What medicines am I on now?”</p>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useStore } from "../store";
import { api } from "../lib/api";
import { PageHeader } from "../components/Layout";
import { StatusPills } from "../components/StatusPills";
import { AlertIcon, CloseIcon, DocIcon, UploadIcon } from "../components/icons";
import { ART } from "../lib/art";
import type { Sample } from "../types";

type Tab = "photo" | "text";
type Photo = { id: string; url: string; problem?: string };
const MAX_PAGES = 10;
const FALLBACK_SAMPLES: Sample[] = [{ id: "heart-failure", title: "Heart failure (synthetic patient)" }];

/** Shrink a photo so its longest side is at most 1800 px, as JPEG. Keeps uploads small on phone data. */
async function shrink(file: File, max = 1800): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

export function AddPapers() {
  const { startJob, offline, job, record } = useStore();
  const [tab, setTab] = useState<Tab>("photo");
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [text, setText] = useState("");
  const [sample, setSample] = useState<string | null>(null);
  const [samples, setSamples] = useState<Sample[]>(FALLBACK_SAMPLES);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (offline) return;
    api.samples().then((s) => s.length && setSamples(s)).catch(() => {});
  }, [offline]);

  // job.rescan from the last attempt: mark the pages to retake.
  useEffect(() => {
    if (!job?.rescan.length) return;
    setTab("photo");
    setPhotos((ps) => ps.map((p, i) => ({ ...p, problem: job.rescan.find((r) => r.page === i + 1)?.problem })));
  }, [job?.rescan]);

  const addFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setError(null);
    const room = MAX_PAGES - photos.length;
    if (files.length > room) setError(`Up to ${MAX_PAGES} pages. Only the first ${room} were added.`);
    try {
      const urls = await Promise.all([...files].slice(0, room).map((f) => shrink(f)));
      setPhotos((ps) => [...ps, ...urls.map((url) => ({ id: crypto.randomUUID(), url }))]);
    } catch {
      setError("One of those files couldn't be opened as a photo.");
    }
  };

  const replace = async (i: number, files: FileList | null) => {
    if (!files?.[0]) return;
    const url = await shrink(files[0]);
    setPhotos((ps) => ps.map((p, j) => (j === i ? { id: crypto.randomUUID(), url } : p)));
  };

  const ready = tab === "photo" ? photos.length > 0 : text.trim().length > 40 || !!sample;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    await startJob(tab === "photo" ? { images: photos.map((p) => p.url) } : sample && !text.trim() ? { sample } : { text });
    setBusy(false);
  };

  const pickSample = (s: Sample) => {
    setSample(s.id);
    setText(s.text ?? "");
  };

  return (
    <div>
      <PageHeader title="Add your papers" eyebrow="Step 1 of 2" art={ART.scan}>
        <p className="mt-3 font-body text-xl text-ink/75">Snap each page, or paste the text.</p>
      </PageHeader>

      <div className="mb-6"><StatusPills /></div>

      <form onSubmit={submit} className="card space-y-6 p-5 @3xl:p-8">
        <div role="tablist" aria-label="How to add your papers" className="flex rounded-full bg-sky-100 p-1">
          {([["photo", "Photo"], ["text", "Text"]] as const).map(([k, l]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`min-h-12 flex-1 rounded-full px-3 text-lg font-semibold ${tab === k ? "bg-white shadow-sm" : "text-ink/75 hover:text-ink"}`}>
              {l}
            </button>
          ))}
        </div>

        {tab === "photo" ? (
          <div className="space-y-4">
            {job?.rescan.length ? (
              <p role="alert" className="flex gap-3 rounded-2xl border border-ink bg-lime p-4 font-body text-lg">
                <AlertIcon className="mt-1 shrink-0" />
                {job.rescan.map((r) => `Please retake page ${r.page} (${r.problem}).`).join(" ")}
              </p>
            ) : null}
            <ol className="grid grid-cols-2 gap-3 @2xl:grid-cols-4">
              {photos.map((p, i) => (
                <li key={p.id} className={`relative overflow-hidden rounded-2xl border-2 ${p.problem ? "border-ink" : "border-sky-100"}`}>
                  <img src={p.url} alt={`Page ${i + 1}`} className="aspect-[3/4] w-full object-cover" />
                  <span className="absolute left-2 top-2 rounded-full bg-ink px-3 py-1 text-sm font-semibold text-white">Page {i + 1}</span>
                  <button type="button" onClick={() => setPhotos((ps) => ps.filter((x) => x.id !== p.id))}
                    aria-label={`Remove page ${i + 1}`} className="absolute right-2 top-2 grid h-11 w-11 place-items-center rounded-full bg-white/90 hover:bg-white">
                    <CloseIcon />
                  </button>
                  {p.problem && (
                    <label className="absolute inset-x-0 bottom-0 flex min-h-12 cursor-pointer items-center justify-center gap-2 bg-lime px-2 text-center text-sm font-semibold">
                      <AlertIcon /> Retake: {p.problem}
                      <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => replace(i, e.target.files)} />
                    </label>
                  )}
                </li>
              ))}
              {photos.length < MAX_PAGES && (
                <li>
                  <button type="button" onClick={() => input.current?.click()}
                    className="flex aspect-[3/4] w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-sky-300 bg-paper p-3 text-center hover:bg-sky-100">
                    {photos.length ? (
                      <span className="grid h-12 w-12 place-items-center rounded-full bg-sky-100 text-sky-700"><UploadIcon /></span>
                    ) : (
                      <img src={ART.scan} alt="" aria-hidden="true" className="w-3/4 rounded-xl mix-blend-multiply" />
                    )}
                    <span className="text-lg font-semibold">{photos.length ? `Add page ${photos.length + 1}` : "Take a photo"}</span>
                    <span className="text-sm text-ink/75">One page per photo</span>
                  </button>
                </li>
              )}
            </ol>
            <input ref={input} type="file" accept="image/*" capture="environment" multiple className="sr-only" aria-label="Add photos of your papers" tabIndex={-1}
              onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            <p className="text-sm text-ink/75">Up to {MAX_PAGES} pages · good light · whole page in frame</p>
          </div>
        ) : (
          <div className="space-y-4">
            <fieldset>
              <legend className="label mb-2">Or start from a sample</legend>
              <div className="flex flex-wrap gap-2">
                {samples.map((s) => (
                  <button key={s.id} type="button" aria-pressed={sample === s.id} onClick={() => pickSample(s)}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 font-semibold ${sample === s.id ? "border-sky-700 bg-sky-100" : "border-sky-300 bg-white hover:bg-sky-100"}`}>
                    <DocIcon /> {s.title}
                  </button>
                ))}
              </div>
            </fieldset>
            <label className="block">
              <span className="label">Discharge papers text</span>
              <textarea value={text} onChange={(e) => { setText(e.target.value); if (!e.target.value) setSample(null); }} rows={12}
                placeholder={"Paste the whole discharge summary here.\nStart a new page with a line that says:  --- page 2 ---"}
                className="mt-2 w-full rounded-2xl border border-sky-300 bg-paper p-4 font-mono text-base leading-relaxed focus:border-sky-700 focus:outline-none" />
            </label>
            <p className="text-sm text-ink/75">Synthetic patients only. Don’t paste real health information into a demo.</p>
          </div>
        )}

        {(error || job?.error) && (
          <p role="alert" className="rounded-2xl border border-ink bg-lime p-4 font-body">{error ?? `We couldn’t start: ${job?.error}`}</p>
        )}

        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={!ready || busy} className="btn-primary min-h-14 px-10 text-lg disabled:cursor-not-allowed disabled:opacity-50">
            {busy ? "Sending…" : "Make it plain"}
          </button>
          {record && <Link to="/summary" className="font-semibold text-sky-700 underline underline-offset-4">Back to your summary</Link>}
        </div>
        {offline && <p className="text-sm text-ink/75">Server offline: you’ll see the built-in sample.</p>}
      </form>
    </div>
  );
}

import { useStore } from "../store";

/** Claude / the three reference DBs / photo reading, from GET /api/status. */
export function StatusPills() {
  const { status, offline } = useStore();
  if (offline) {
    return (
      <ul className="flex flex-wrap gap-2" aria-label="Server status">
        <Pill ok={false} label="Server offline · using the built-in sample" />
      </ul>
    );
  }
  if (!status) return null;
  const db = status.dbs ?? {};
  const names = { drugs: "Drug labels", terms: "Medical terms", hospital: "Hospital records" } as const;
  // All good: one calm pill instead of five. Anything not ready: list each so it's clear what's waiting.
  const allReady = !!status.claude && !!status.vision && (Object.keys(names) as (keyof typeof names)[]).every((k) => db[k]?.ready);
  if (allReady) {
    return (
      <ul className="flex flex-wrap gap-2" aria-label="Server status">
        <Pill ok label="Ready: AI, drug labels, medical terms, hospital records and photo reading" />
      </ul>
    );
  }
  return (
    <ul className="flex flex-wrap gap-2" aria-label="Server status">
      <Pill ok={!!status.claude} label={status.claude ? "AI ready" : "AI unavailable"} />
      {(Object.keys(names) as (keyof typeof names)[]).map((k) => {
        const d = db[k];
        return <Pill key={k} ok={!!d?.ready} label={`${names[k]} ${d?.ready ? "ready" : "seeding…"}`} />;
      })}
      <Pill ok={!!status.vision} label={status.vision ? "Photo reading ready" : "Photo reading off"} />
    </ul>
  );
}

function Pill({ ok, label }: { ok: boolean; label: string }) {
  return (
    <li className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-sm font-medium ${ok ? "bg-sky-100 text-sky-900" : "border border-ink bg-lime text-ink"}`}>
      <span aria-hidden="true">{ok ? "●" : "○"}</span> {label}
    </li>
  );
}

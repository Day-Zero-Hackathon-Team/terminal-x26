import type { Med } from "../types";
import { AlertIcon, StopIcon } from "./icons";

// HALO palette only: meaning is carried by words + icon, never colour alone.
export function StatusTag({ status }: { status: Med["status"] }) {
  const map = {
    new: { label: "New", cls: "bg-sky-100 text-sky-900" },
    changed: { label: "Changed", cls: "bg-sky-100 text-sky-900" },
    continued: { label: "Same as before", cls: "border border-sky-300 text-ink" },
    stopped: { label: "Stopped", cls: "bg-ink text-white" },
  }[status];
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold ${map.cls}`}>
      {status === "stopped" && <StopIcon />} {map.label}
    </span>
  );
}

export function ConflictTag() {
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-ink bg-lime px-3 py-1 text-sm font-semibold text-ink">
      <AlertIcon /> Check dose
    </span>
  );
}

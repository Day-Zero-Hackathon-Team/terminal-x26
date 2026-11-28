import type { WsEvent } from "../types";

// Rehearsal-only playback for ?demo=1. Same WsEvent shapes the server sends, so it drives the real UI paths.
// The header labels this mode "Demo playback (not live)". Never record the submission video with it.
const ev = (id: string, tool: string, question: string, answer: string, sources: string[]): WsEvent => ({
  type: "voice.event",
  event: { id, at: 0, tool, question, answer, sources },
});

const script: { after: number; event: WsEvent }[] = [
  { after: 1500, event: { type: "ui.navigate", view: "summary" } },
  { after: 2500, event: ev("d1", "get_discharge_overview", "Why was I in the hospital?", "Your heart failure got worse, so fluid built up in your body. You were in Riverside General from November 21 to 26.", ["p1:L5"]) },
  { after: 7000, event: { type: "ui.navigate", view: "meds" } },
  { after: 7500, event: ev("d2", "explain_medication", "How much carvedilol do I take?", "Your papers say 12.5 mg, but your hospital record says 25 mg. Please check with your care team before your next dose.", ["p1:L9", "record:carvedilol"]) },
  { after: 13000, event: { type: "ui.readAloud", section: "warnings" } },
  { after: 13200, event: ev("d3", "check_symptom", "I gained 3 pounds since yesterday. Is that bad?", "Your papers say to call 911 or go to the emergency room if you gain more than 2 lb in one day or 5 lb in one week.", ["p1:L23", "p1:L24"]) },
  { after: 20000, event: { type: "ui.navigate", view: "today" } },
  { after: 20500, event: { type: "dose.logged", log: { id: "demo-dose", generic: "carvedilol", slot: "morning", takenAt: "" }, adherence: { taken: 1, due: 7 } } },
  { after: 20600, event: ev("d4", "log_dose", "I just took my carvedilol.", "Logged carvedilol 12.5 mg for this morning. That's 1 of 7 doses today.", ["p1:L9"]) },
  { after: 25000, event: ev("d5", "ask_discharge_papers", "Can I drink alcohol?", "Your papers don't say. Please ask your care team.", []) },
];

export function playDemo(emit: (e: WsEvent) => void): () => void {
  const timers = script.map(({ after, event }) =>
    setTimeout(() => {
      if (event.type === "voice.event") event.event.at = Date.now();
      if (event.type === "dose.logged") event.log.takenAt = new Date().toISOString();
      emit(event);
    }, after),
  );
  return () => timers.forEach(clearTimeout);
}

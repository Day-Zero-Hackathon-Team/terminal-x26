import type { WsEvent } from "../types";

// Rehearsal-only playback for ?demo=1. Uses the same WsEvent shapes the server sends,
// so it exercises the real UI paths. The header labels this mode "Demo playback", never "Live".
const script: { after: number; event: WsEvent }[] = [
  {
    after: 2500,
    event: {
      type: "voice.event",
      event: {
        id: "demo-1",
        at: Date.now(),
        tool: "explain_medication",
        question: "What's furosemide for?",
        answer: "It's a water pill. It helps your body get rid of extra fluid. Take 40 mg two times a day.",
        sources: ["p1:L8"],
      },
    },
  },
  {
    after: 7000,
    event: {
      type: "voice.event",
      event: {
        id: "demo-2",
        at: Date.now(),
        tool: "explain_medication",
        question: "How much carvedilol do I take?",
        answer:
          "Your papers say 12.5 mg, but your hospital record says 25 mg. Please check with your care team before your next dose.",
        sources: ["p1:L9", "record:carvedilol"],
      },
    },
  },
  { after: 12000, event: { type: "ui.navigate", view: "schedule" } },
  {
    after: 12500,
    event: {
      type: "dose.logged",
      log: { id: "demo-dose", generic: "carvedilol", slot: "morning", takenAt: new Date().toISOString() },
      adherence: { taken: 1, due: 8 },
    },
  },
  {
    after: 13000,
    event: {
      type: "voice.event",
      event: {
        id: "demo-3",
        at: Date.now(),
        tool: "log_dose",
        question: "I just took my carvedilol.",
        answer: "Logged carvedilol 12.5 mg for this morning.",
        sources: ["p1:L9"],
      },
    },
  },
  {
    after: 18000,
    event: {
      type: "voice.event",
      event: {
        id: "demo-4",
        at: Date.now(),
        tool: "check_symptom",
        question: "I gained 3 pounds since yesterday. Is that bad?",
        answer:
          "Your papers say to call 911 or go to the emergency room if you gain more than 2 lb in one day or 5 lb in one week.",
        sources: ["p1:L23", "p1:L24"],
      },
    },
  },
  { after: 18200, event: { type: "ui.navigate", view: "summary" } },
];

export function playDemo(emit: (e: WsEvent) => void): () => void {
  const timers = script.map(({ after, event }) =>
    setTimeout(() => {
      if (event.type === "voice.event") event.event.at = Date.now();
      emit(event);
    }, after),
  );
  return () => timers.forEach(clearTimeout);
}

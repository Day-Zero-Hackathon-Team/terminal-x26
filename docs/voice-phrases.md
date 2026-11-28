# Day One: VoiceOS phrase cheat sheet

Say these exactly in rehearsal. If a phrase routes to the wrong tool, sharpen that tool's
description in both `apps/mcp/src/tools.ts` and `voiceos.integration.json` (verify.ts checks that they match).

| # | Say | Tool | Expect (card) |
|---|---|---|---|
| 1 | "Why was I in the hospital?" | `get_discharge_overview` | "Your hospital stay" + key facts |
| 2 | "What medicines am I on now?" | `list_medications` | list, New/Changed badges, carvedilol "Check dose" (red) |
| 3 | "What did they stop?" | `list_medications` (stopped) | Naproxen, Stopped (red) |
| 4 | "What's furosemide for?" | `explain_medication` | "Furosemide 40 mg" + what it's for |
| 5 | "How much carvedilol do I take?" | `explain_medication` | conflict badges, 12.5 mg on papers vs 25 mg on record |
| 6 | "What's due tonight?" | `whats_due` (tonight) | countdown to 6:00 PM + list |
| 7 | "I just took my carvedilol." | `log_dose` | confirmation card, then progress ring |
| 8 | "What does BID mean?" | `explain_term` | "Two times a day" |
| 9 | "I gained 3 pounds since yesterday. Is that bad?" | `check_symptom` | "Call 911" + the paper's line |
| 10 | "Can I drink alcohol?" | `ask_discharge_papers` | "Your papers don't say" + "Ask your care team" |
| 11 | "Can I take a bath?" | `ask_discharge_papers` | "From your papers" + line 19 |

Backups if ASR mishears a drug: say the brand name ("Lasix", "Coreg").
`asr.vocabulary` holds the 7 demo generics + "Day One", "BID", "PRN" (the host honours about 10 terms).

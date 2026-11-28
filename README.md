# Day One Voice

**Team Day Zero · CANtutor Terminal X26 · Sat Nov 28 2026 · TMU Engineering Building**

A voice companion for the papers you bring home from hospital. A patient loads their discharge sheet once, then just **talks to VoiceOS**: *"What's furosemide for?"*, *"What's due tonight?"*, *"I gained 3 pounds today, is that bad?"*, *"I just took my carvedilol."* Every answer is spoken back, shown as a VoiceOS card, and **highlighted on the exact line of the original discharge sheet** it came from. If the papers don't cover it, Day One says so: *"Your papers don't say. Please ask your care team."*

> Rebuilt from scratch today from our earlier project, [Day One](https://github.com/Day-Zero-Hackathon-Team/day-one), for the VoiceOS prompt. Zetaris, the old AI provider, the memory engine and the 6-agent pipeline are gone; the safety rules and the plain-language design stay.

## The prompt

"You have 6 hours to build a web app that integrates VoiceOS." Lead sponsors: Units and VoiceOS (YC P25). Hayden Chen from VoiceOS judges, so **real VoiceOS integration has to work live** in the demo.

## How it works

```
Patient ──voice──▶ VoiceOS ──MCP (stdio)──▶ apps/mcp ──HTTP──▶ apps/server ──WebSocket──▶ apps/web
                   (desktop)                 8 tools            discharge record,        summary, schedule,
                                                                Claude, safety checks    original sheet, voice rail
```

| Piece | What it does |
|---|---|
| `apps/web` | Load papers → **Summary** (911 card, medicine changes, follow-ups) · **Today** (schedule, doses taken, weight) · **Original sheet** (numbered lines that glow when a voice answer cites them) · **Voice rail** (live feed of every VoiceOS question and answer) |
| `apps/server` | Numbers every line of the sheet, extracts medicines, warnings and follow-ups with Claude (every item linked to its source lines), checks every dose and warning sign in code, answers grounded questions |
| `apps/mcp` | The VoiceOS integration: `get_discharge_overview`, `list_medications`, `explain_medication`, `whats_due`, `explain_term`, `check_symptom`, `ask_discharge_papers`, `log_dose` (with a confirmation card) |

### Safety rules (non-negotiable)
- Nothing is said without a source line. No source → "ask your care team".
- Never resolve a conflict: *"Your papers say 12.5 mg, but your hospital record says 25 mg. Please check with your care team."*
- Never drop or soften a warning sign. Symptom answers quote the papers word for word.
- Synthetic patients only. Prototype, not medical advice.

## Docs (give these to your coding agent)

| File | What's in it |
|---|---|
| [`BUILD_PLAN.md`](BUILD_PLAN.md) | **The plan we're building.** Contracts (types, HTTP, WebSocket, MCP tools), who owns what, timeline, demo script |
| [`docs/voiceos-cheat-sheet.md`](docs/voiceos-cheat-sheet.md) | VoiceOS integration facts: install path, card blocks, limits that silently drop cards |
| [`ACCESSIBILITY.md`](ACCESSIBILITY.md) | WCAG 2.2 AA requirements: text size, reading mode, read aloud, high contrast, colour-blind safety, keyboard and voice access |
| [`PLAN.md`](PLAN.md) | ⚠️ Superseded (HALO circle-to-ask concept). Kept for reference only |

## Design

Figma: **[Day One Voice — Brand & Screens](https://www.figma.com/design/5gJBBjoJluc1W2n3tg2R5b)** (page "Day One Voice")

| Frame | |
|---|---|
| 01 Logo | Wordmark with the Day One brand dot, "Voice" lockup, app icons |
| 02 Landing hero | "GOING HOME, *MADE CLEAR.*" over a discharge sheet with the cited line highlighted |
| 03 Summary + Voice rail | The main demo screen, Franklin Kris heart-failure case |
| 04 Today | Schedule, next-dose countdown, doses-taken ring, weight and fluids |
| 05 Load papers | Empty state and the 15-second "reading your papers" progress state |
| 06 VoiceOS result cards | Approximations of the cards each tool returns |
| 07 Accessibility | Comfort panel, reading mode, high contrast, colour-safe chart |

**Tokens for code:** the calm brand layer is Sky `#2457DB` / Deep Sky `#0A35B8` / Ink `#0D1747` / Lime `#EEF8B4` / Paper `#F5F7FE`, with the sky gradient on marketing surfaces only. Inside the app the Day One "Calm & Critical" tokens carry meaning: info `#2563EB`, critical `#DC2626` (red flags and stopped medicines **only**), success `#16A34A`, brand dot `#FF4A1C`. Display type is Instrument Serif; UI is Inter; patient-facing body copy is Atkinson Hyperlegible. All are free on Google Fonts.

## Team

| Who | Owns |
|---|---|
| Ayaan | Frontend: Figma, then `apps/web` |
| Yusuf | VoiceOS: `apps/mcp`, demo, video |
| Dilan | Backend: `apps/server`, `data/`, `scripts/` |

## Rules to remember

Everything we submit must be built during the **10:00 AM to 4:00 PM** window. Libraries, frameworks, APIs and AI tools are fine. Every team submits an application video; judges care about what actually runs, how well it answers the prompt, and how much we shipped. **Submit by 3:50.**

## Running it

To be filled in once the apps exist (Dilan, see `BUILD_PLAN.md` §8). Expected shape:

```bash
npm install
```

```bash
npm run dev            # server on :8787 + web on :5173
```

Then in VoiceOS: Settings → Agent Mode → Integrations → **Install from folder** → `apps/mcp`.

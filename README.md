# Halo

**Team Day Zero · CANtutor Terminal X26 · Sat Nov 28 2026 · TMU Engineering Building**

**Your discharge papers, spoken plainly.** Halo is a voice companion for the papers you bring home from hospital. The patient loads their discharge sheet once, then just **talks to VoiceOS**:

- *"What's furosemide for?"*
- *"What's due tonight?"*
- *"I gained 3 pounds today, is that bad?"*
- *"I just took my carvedilol."*

Every answer is spoken back, shown as a VoiceOS card, and **pointed at the exact line of the papers** it came from. If the papers don't cover it, Halo says so: *"Your papers don't say. Please ask your care team."*

> Halo is a **new project, built from scratch today**. It shares the problem space (making discharge papers understandable) with our earlier project, but no code, screens or design come from it.

## The prompt

"You have 6 hours to build a web app that integrates VoiceOS." Lead sponsors: Units and VoiceOS (YC P25). Hayden Chen from VoiceOS judges, so **real VoiceOS integration has to work live** in the demo.

## How it works

```
Patient ──voice──▶ VoiceOS ──MCP (stdio)──▶ apps/mcp ──HTTP──▶ apps/server ──WebSocket──▶ apps/web
                   (desktop)                 8 tools            the papers, Claude,      home, medicines,
                                                                safety checks            ask, get help
```

| Piece | What it does |
|---|---|
| `apps/web` | Mobile-first web app. **Home** (ask bar, up-next medicines, shortcuts) · **Medicines** (new / changed / same / stopped, dose-conflict flag) · **Ask** (the question, the answer, the source line highlighted on the papers) · **Get help** (when to call 911, one-tap call) |
| `apps/server` | Numbers every line of the papers, pulls out medicines, warnings and follow-ups with Claude (every item linked to its source lines), checks doses and warning signs in code, answers grounded questions |
| `apps/mcp` | The VoiceOS integration (open PR: [Day-Zero-Hackathon-Team/terminal-x26#3](https://github.com/Day-Zero-Hackathon-Team/terminal-x26/pull/3)): `get_discharge_overview`, `list_medications`, `explain_medication`, `whats_due`, `explain_term`, `check_symptom`, `ask_discharge_papers`, `log_dose` (with a confirmation card) |

### Safety rules (non-negotiable)
- Nothing is said without a source line. No source → "ask your care team".
- Never resolve a conflict: *"Your papers say 12.5 mg, but your hospital record says 25 mg. Please check with your care team."*
- Never drop or soften a warning sign. Symptom answers quote the papers word for word.
- Synthetic patients only. Prototype, not medical advice.

## Docs (give these to your coding agent)

| File | What's in it |
|---|---|
| [`BUILD_PLAN.md`](BUILD_PLAN.md) | **The build plan.** Contracts (types, HTTP, WebSocket, MCP tools), who owns what, timeline, demo script. *Where it says "Day One", read Halo; ignore its "Day One design tokens" line and use the Design section below.* |
| [`docs/voiceos-cheat-sheet.md`](docs/voiceos-cheat-sheet.md) | VoiceOS integration facts: install path, card blocks, limits that silently drop cards |
| [`ACCESSIBILITY.md`](ACCESSIBILITY.md) | WCAG 2.2 AA: text size, reading mode, read aloud, high contrast, colour-blind safety, keyboard and voice access |
| [`PLAN.md`](PLAN.md) | Superseded first concept (circle-to-ask). Source of the Halo name and brand only |

## Design

Figma: **[Halo — Brand & Screens](https://www.figma.com/design/5gJBBjoJluc1W2n3tg2R5b)**, page **"Halo"**. The other pages are archived and shouldn't be built from.

| Frame | |
|---|---|
| 01 Showcase | The phone home screen surrounded by glass widgets: doses this week, notifications, care team, a voice answer with its source line, morning weight, when to get help |
| 02 Screens | Medicines · Ask (answer + highlighted line on the papers) · Get help |
| 03–05 | Logo, colour, typography |

**Colours: the HALO palette only. Don't add other hues, including red or green.**

| Token | Hex | Use |
|---|---|---|
| Deep Sky | `#0A35B8` | Gradients, emphasis, warning rows on the Get help screen |
| Sky | `#2457DB` | Primary buttons, active tab, links |
| Haze | `#5B83EA` | Chart marks, chips on blue |
| Cloud | `#A8BFF5` | Borders, avatars |
| Mist | `#E3EBFD` | Icon bubbles, soft panels |
| Ink | `#0D1747` | Text, the mic button, the Get help screen |
| Halo Lime | `#EEF8B4` | Voice / listening accents, the source-line highlight, **dose-conflict and warning flags** (always with an alert icon and words), the Call 911 button |
| Paper | `#F5F7FE` | App background |
| White | `#FFFFFF` | Cards (glass cards = white at 68% with background blur) |

Background gradient: Mist → Cloud → Haze → Sky. **Type:** Instrument Serif for display and questions, Geist for everything else (both free on Google Fonts). Corners: cards 24–32px, buttons fully rounded.

## Team

| Who | Owns |
|---|---|
| Ayaan | Frontend: Figma, then `apps/web` |
| Yusuf | VoiceOS: `apps/mcp`, demo, video |
| Dilan | Backend: `apps/server`, `data/`, `scripts/` |

## Rules to remember

Everything we submit must be built during the **10:00 AM to 4:00 PM** window. Libraries, frameworks, APIs and AI tools are fine. Every team submits an application video; judges care about what actually runs, how well it answers the prompt, and how much we shipped. **Submit by 3:50.**

## Running it

To be filled in once the apps exist. Expected shape:

```bash
npm install
```

```bash
npm run dev            # server on :8787 + web on :5173
```

VoiceOS: Settings → Agent Mode → Integrations → **Install from folder** → `apps/mcp`. See `apps/mcp/README.md` (PR #3) for `bun verify.ts`.

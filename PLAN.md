# HALO — Team Plan & Agent Brief (Terminal X26, Day Zero)

> ⚠️ **SUPERSEDED.** The team is building **Halo, the discharge-papers voice app**: see [`BUILD_PLAN.md`](BUILD_PLAN.md) and [`README.md`](README.md). This first concept (circle-to-ask) is kept for reference only; the Halo name and brand carried over. Don't give this file to your agent.

> **Working name: HALO** (you *circle* things). Alternatives if we hate it: Lasso, Orbit, Ringo. Decide in the first 5 minutes, then search-and-replace.
>
> **How to use this file:** paste the **Agent Brief** section below into your coding agent (Claude Code, Cursor, etc.) as its first message, then tell it which **Workstream** (A/B/C/D) is yours. Everything an agent needs to build its piece without stepping on others is in here: the contracts in section 4 are the source of truth.
>
> **Also give your agent [`ACCESSIBILITY.md`](ACCESSIBILITY.md).** This is a healthcare-rooted app: WCAG 2.2 AA, text size, reading mode, high contrast, colour-blind modes and keyboard/voice circling are core requirements, not polish.

---

## 0. Hackathon rules (don't break these)

- Build window: **10:00 AM – 4:00 PM, Sat Nov 28 2026**. **No app code before 10:00.** This file is planning only.
- Judge: Hayden Chen (VoiceOS). **Real VoiceOS integration has to work live in the demo.** That matters more than polish.
- We submit an **application video**. Judges score: does it run, how well it fits the prompt ("a web app that integrates VoiceOS"), and how much we shipped.

---

## 1. Agent Brief (paste this into your agent)

```
We are rebuilding our earlier project "Day One" from scratch under a new name, HALO,
for a 6-hour hackathon. All code is written today. Remove Zetaris entirely: no Zetaris
SDK, config, env vars or naming. Its data role is replaced by our own small backend
(in-memory store + JSON file, optional SQLite).

What HALO is: a web app where you CIRCLE anything on screen with your mouse or trackpad
(text, an image, a chart, part of a page), then TALK about it through VoiceOS
("what is this?", "save this", "turn this into tasks", "compare this with the last one").
VoiceOS reaches HALO through our own custom MCP server. The tools on that server read
what you circled and act on it, and every result shows up live in the web UI.

Stack (do not change without telling the team):
- Monorepo, npm workspaces, TypeScript everywhere, Node 20+
- apps/web    : Vite + React + TS + Tailwind (UI, lasso overlay, live board)
- apps/server : Express + ws (WebSocket) on http://localhost:8787. Holds state and
                calls Claude for vision/reasoning.
- apps/mcp    : MCP server (stdio) built with @modelcontextprotocol/sdk. VoiceOS launches
                it. It ONLY talks to apps/server over HTTP. It holds no state itself.
- LLM: Anthropic API, model "claude-sonnet-5-5" (fast) via @anthropic-ai/sdk, key in
  ANTHROPIC_API_KEY (apps/server/.env, never committed)

Hard rules:
- The MCP server uses stdio. NEVER write to stdout in apps/mcp (no console.log). It
  corrupts the protocol. Use console.error for logs.
- Follow the API, WebSocket and MCP contracts in PLAN.md section 4 exactly so the
  pieces plug together.
- Small commits, push often, one feature branch per workstream, merge to main via PR.
- Pick the simplest thing that demos well. No auth, no accounts, single user, localhost.

My workstream is: <A | B | C | D>. Read PLAN.md sections 3-6 for my scope.
```

---

## 2. Day One: what we keep vs. drop

> **TODO (Ayaan, 2 min):** list the Day One features we're carrying over, so agents can rebuild them on the new stack. I couldn't read the `day-one` repo when drafting this.

| Keep (rebuild on new stack) | Drop |
|---|---|
| _fill in: core screens / features of Day One_ | **Zetaris**: every import, config file, env var and mention |
| _fill in_ | Anything that needs accounts/auth |
| _fill in_ | Anything that can't be shown in a 90-second demo |

The new core loop (circle → speak → live result) goes **on top of** whatever Day One content we keep. Day One's screens become the things you circle.

---

## 3. Architecture

```
 ┌──────────────┐  voice   ┌───────────┐  stdio (MCP)  ┌──────────────┐  HTTP  ┌────────────────┐
 │   Speaker    │ ───────▶ │  VoiceOS  │ ────────────▶ │  apps/mcp    │ ─────▶ │  apps/server   │
 └──────────────┘          │ (desktop) │ ◀──────────── │ (tools only) │ ◀───── │ Express + ws   │
                           └───────────┘  tool results └──────────────┘        │ state + Claude │
                                                                                └───────┬────────┘
                         lasso + screenshot (HTTP POST)                                 │ WebSocket
 ┌──────────────────────────────────────────────────────────────┐   live events       │ (push)
 │ apps/web  (browser)  lasso overlay · selection tray · board │ ◀────────────────────┘
 └──────────────────────────────────────────────────────────────┘
```

- **The browser never talks to VoiceOS directly.** VoiceOS → MCP tool → server → WebSocket → browser.
- **The server is the single source of truth** (current selection, selection history, board cards).
- Everything runs on the demo laptop (VoiceOS is a desktop app and launches our MCP server locally). Deploying the web UI is optional and comes last.

### Connecting VoiceOS (verify against the official guide: https://www.voiceos.com/guide/build-mcp-integration)
1. `npm run build -w apps/mcp` (or run it with `tsx`).
2. VoiceOS → Settings → **Custom integrations** → Add.
3. Launch command with **absolute paths**, e.g. `npx tsx /Users/<you>/terminal-x26/apps/mcp/src/index.ts` (or `node /abs/path/apps/mcp/dist/index.js`).
4. Restart or reload VoiceOS and say something that should trigger a tool ("What did I just circle?").
5. Debug without VoiceOS: `npx @modelcontextprotocol/inspector npx tsx apps/mcp/src/index.ts`.

---

## 4. Contracts (source of truth: change only with a team heads-up)

### 4.1 Types (`packages/shared/types.ts`, or copy into each app)

```ts
export type Selection = {
  id: string;            // nanoid
  createdAt: number;     // ms epoch
  bbox: { x: number; y: number; w: number; h: number }; // page coords
  path: { x: number; y: number }[];                     // lasso points
  text: string;          // DOM text found inside the bbox (may be "")
  imageDataUrl: string;  // PNG of the circled region (html2canvas crop), "data:image/png;base64,..."
  source: string;        // which view or panel it came from, e.g. "notes", "chart"
};

export type Card = {
  id: string;
  createdAt: number;
  kind: "answer" | "saved" | "tasks" | "compare" | "summary";
  title: string;
  body: string;          // markdown
  selectionIds: string[];
  tasks?: { text: string; done: boolean }[];
};
```

### 4.2 Server HTTP (`http://localhost:8787`)

| Method | Path | Body → Response | Used by |
|---|---|---|---|
| POST | `/api/selection` | `Omit<Selection,"id"\|"createdAt">` → `Selection` | web |
| GET | `/api/selection/current` | → `Selection \| null` | mcp |
| GET | `/api/selection/history?limit=5` | → `Selection[]` (newest first) | mcp |
| POST | `/api/ask` | `{ question: string, selectionIds?: string[] }` → `Card` (Claude looks at the images and text) | mcp |
| POST | `/api/cards` | `Partial<Card>` → `Card` | mcp |
| GET | `/api/cards` | → `Card[]` | web, mcp |
| PATCH | `/api/cards/:id` | `Partial<Card>` → `Card` | web, mcp |
| POST | `/api/ui` | `{ action: "highlight"\|"navigate"\|"clear", payload: any }` → `{ ok: true }` | mcp |

Default `selectionIds` = `[currentSelection.id]`.

### 4.3 WebSocket (`ws://localhost:8787/ws`): server → browser events

```ts
type WsEvent =
  | { type: "selection.created"; selection: Selection }
  | { type: "card.created"; card: Card }
  | { type: "card.updated"; card: Card }
  | { type: "agent.thinking"; label: string }          // show a spinner/toast: "Halo is looking…"
  | { type: "ui.highlight"; query: string; bbox?: Selection["bbox"] }
  | { type: "ui.navigate"; view: string }
  | { type: "ui.clear" };
```

### 4.4 MCP tools (`apps/mcp`): what VoiceOS can call

Tool **descriptions matter**: VoiceOS's model picks tools from them. Keep them plain English and specific.

| Tool | Args | Does |
|---|---|---|
| `get_current_selection` | – | Returns what the user just circled: text plus the image (as MCP `image` content), so VoiceOS can "see" it. |
| `ask_about_selection` | `question: string` | Server sends the selection to Claude and creates an **answer card** on screen. Returns a short spoken summary. |
| `save_selection` | `title?: string, note?: string` | Pins the circled thing to the board as a **saved card**. |
| `make_tasks_from_selection` | `instructions?: string` | Pulls action items out of the circled content into a **tasks card**. |
| `compare_recent_selections` | `count?: number (default 2)` | Compares the last N circles in a **compare card**. |
| `highlight_on_screen` | `query: string` | Reverse circle: the app finds the matching element and **draws a halo around it**. |
| `navigate` | `view: string` | Switches the app view (e.g. "board", "notes", one of the Day One screens). |
| `summarize_session` | – | Summary card of everything circled and saved today. |
| `complete_task` | `cardId: string, index: number` | Checks off a task by voice. |
| `set_accessibility`, `read_aloud`, `circle_element`, `describe_screen` | see ACCESSIBILITY.md §4 | Voice-controlled accessibility and hands-free circling. |

Tool results should be **short, speakable sentences** (VoiceOS may read them aloud). The detail goes on the screen as a card.

---

## 5. Workstreams (one person or agent each; merge every ~60 min)

**A. Web UI and lasso (apps/web)**
- App shell: left sidebar (views), main canvas (Day One content plus demo content: a chart, a dense paragraph, an image, a list), right panel = **Board** of cards.
- **Lasso overlay:** hold `Alt` (or toggle a "Circle" button), draw a freehand path on a full-page `<canvas>`, render a glowing halo stroke, then on mouseup compute the bbox, crop a screenshot (`html2canvas`), collect text from elements intersecting the bbox, and `POST /api/selection`.
- Selection tray: thumbnail of the current circle, with a "listening via VoiceOS" pill.
- WS client: render cards live with animation, an `agent.thinking` toast, and `ui.highlight` (find an element by text match or `data-halo-label` and animate a halo ring around it).

**B. Server and AI (apps/server)**
- Express + ws, in-memory store, persisted to `data.json` on change (survives restarts during the demo).
- All endpoints in 4.2, broadcasting WS events in 4.3.
- `/api/ask`: Claude call with image blocks plus the text. System prompt: "You are Halo. The user circled this region of their screen. Answer concisely in markdown; first line is a ≤12-word title."
- Prompts for tasks, compare and summary (return JSON, parse, build the Card).
- Emit `agent.thinking` before each Claude call.

**C. MCP server and VoiceOS (apps/mcp)**
- `@modelcontextprotocol/sdk`, `StdioServerTransport`, every tool in 4.4, each one a thin `fetch` to the server.
- `get_current_selection` returns `[{type:"text",...},{type:"image",data:<base64>,mimeType:"image/png"}]`.
- Get it registered in VoiceOS **within the first 90 minutes** (biggest risk). Test with MCP Inspector first.
- Own the "VoiceOS phrases that reliably trigger each tool" cheat sheet for the demo.

**D. Day One port, demo and video (floating)**
- Rebuild the kept Day One screens (section 2) inside apps/web as circle-able content, with `data-halo-label` attributes so `highlight_on_screen` can find things.
- Rip out every Zetaris reference; seed realistic demo data.
- Write the demo script (section 7), rehearse it, record the submission video, write the final README.
- If there are only 3 of us, D's work is split between A and C.

---

## 6. Timeline (hard checkpoints)

| Time | Milestone |
|---|---|
| 10:00–10:15 | Lock name, confirm Day One keep list, scaffold monorepo (one person pushes the skeleton, everyone pulls) |
| 10:15–11:30 | A: lasso posts selections · B: endpoints + WS · C: MCP tools working in Inspector |
| **11:30** | **Checkpoint 1:** circle in browser → `get_current_selection` works from Inspector |
| 11:30–12:30 | C: **live in VoiceOS** · B: Claude `/api/ask` · A: board renders cards live |
| **12:30** | **Checkpoint 2:** speak to VoiceOS → answer card appears on screen (MVP. Everything after is bonus) |
| 12:30–2:30 | Save / tasks / compare / highlight / navigate / summary · Day One screens ported · polish animations |
| 2:30 | **Feature freeze.** Bugs and polish only |
| 2:30–3:30 | Rehearse demo ×3, record video, fallback recording |
| 3:30–4:00 | README, submit. **Submit by 3:50**, not 3:59 |

---

## 7. Demo script (≈90 s)

1. "This is Halo. You circle anything and just talk to it." Open a Day One screen.
2. Circle a chart: *"Hey, what's going on here?"* → answer card animates in.
3. Circle a messy paragraph: *"Turn this into tasks."* → tasks card. *"Check off the first one."*
4. Circle a second chart: *"Compare this with the last one."* → compare card.
5. Reverse circle: *"Where's the revenue total?"* → the app draws a halo around it on screen.
6. Accessibility beat (ACCESSIBILITY.md §7): *"Circle the chart"* → *"Make the text bigger"* → *"Read it to me."*
7. *"Summarize what I did."* → session summary. "All of that went through VoiceOS calling our own MCP server."

Record a backup take as soon as Checkpoint 2 works, in case anything breaks later.

---

## 8. Risks and fallbacks

| Risk | Fallback |
|---|---|
| VoiceOS won't launch our MCP server | Absolute paths, `node` instead of `npx`, check that nothing logs to stdout, run `chmod +x`, restart VoiceOS. Ask the VoiceOS team on site early. |
| Wrong tool picked by voice | Sharpen tool descriptions; fewer, more distinct tools; rehearse exact phrases |
| html2canvas misses some content (cross-origin images, canvas charts) | Serve demo images locally; for charts use `chart.toDataURL()`; last resort `getDisplayMedia` screen capture |
| Claude latency | Sonnet, small crops (max 1024px), `agent.thinking` toast so the wait looks intentional |
| Merge hell | Contracts in section 4 are frozen; each workstream owns its own folder |

---

## 9. Setup checklist (fill at 10:00)

- [ ] Name locked: ______
- [ ] Day One keep list filled (section 2)
- [ ] `ANTHROPIC_API_KEY` shared privately (**not** in git). Add `.env` to `.gitignore` on the first commit
- [ ] VoiceOS installed on the **demo laptop**, and whoever owns C has access to it
- [ ] Demo laptop owner: ______ · Video owner: ______
- [ ] Deploy target (optional, web UI only): Vercel

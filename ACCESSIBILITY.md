# Halo — Accessibility Spec (paste into your agent with BUILD_PLAN.md)

> **Applies to Halo, the discharge-papers voice app** ([`BUILD_PLAN.md`](BUILD_PLAN.md)). It was first written for the HALO concept, so read it with these swaps: *circling* → selecting a section or a line of the original sheet; `circle_element` → not needed (VoiceOS answers already highlight their source lines); `ui.circle` → `ui.highlight`. Everything else (tokens, Comfort settings, reading mode, read aloud, contrast, colour vision, keyboard access, health-safe content, QA) applies as written. **Colour rule:** we use the HALO palette only. Warnings and dose conflicts get **no red**; they use Ink and Lime plus an alert icon and words ("Check dose", "Call 911"), which also satisfies "never colour alone".

> HALO grew out of Day One, a **healthcare app**. Our users include older adults, people with low vision, colour-blind people, people with tremors or limited hand movement, and people who are tired, sick or stressed. Accessibility is **part of the product, not polish**, and it makes a strong demo moment ("Hey, make the text bigger").
>
> **Target:** WCAG 2.2 Level AA. (Ontario's AODA points organizations at WCAG AA, so this is also the bar a real Toronto health product would have to meet.)

---

## 0. Agent brief (paste this under the PLAN.md brief)

```
Accessibility is a core requirement (WCAG 2.2 AA, healthcare audience). Follow ACCESSIBILITY.md:
- All colours come from CSS variables in apps/web/src/styles/tokens.css. No hex values in components.
- Accessibility settings live on <html> as data attributes: data-text, data-contrast,
  data-vision, data-reading, data-motion. Components only use tokens, so modes work automatically.
- Sizes are rem-based. Never use px for font sizes, and never fix the height of a text container.
- Every action works three ways: mouse, keyboard and voice (VoiceOS MCP tool).
- New board cards are announced in an aria-live region. Every control has a visible focus ring.
- Respect prefers-reduced-motion, prefers-contrast and forced-colors.
```

---

## 1. Audit of our current brand (contrast measured with the WCAG formula)

AA needs **4.5:1** for body text, **3:1** for large text (≥24px, or ≥18.66px bold) and **3:1** for UI parts and chart marks.

| Pair | Ratio | Verdict | Fix |
|---|---|---|---|
| Ink `#0D1747` on White / Paper / Lime / Mist | 17.1 / 15.9 / 15.2 / 14.3 | ✅ AAA | Keep: this is our main text pairing |
| White on Deep Sky `#0A35B8` | 9.5 | ✅ | — |
| White on Sky `#2457DB` | 6.1 | ✅ | — |
| White on the **light half of the hero gradient** (`#8EAAF0` → `#C9D7FA`) | 2.3 → 1.4 | ❌ fails even for huge text | Re-stopped the gradient (§2). "SAY IT." is now **Ink** |
| Ink at 45% opacity (the "VIEWS" label) | 2.9 | ❌ | Minimum **75% opacity** for secondary text (7.7:1) |
| Ink at 60% opacity (card labels) | 4.6 | ⚠️ barely passes | Use 75% |
| Cloud `#A8BFF5` chart bars on white | 1.8 | ❌ (chart marks need 3:1) | Use Haze `#5B83EA` (3.6) or darker, plus value labels |
| Green status dot on Lime | 2.9 | ❌, and it's colour-only | Add a ✓ icon and keep the "connected" text |
| Lime `#EEF8B4` focus ring on white | 1.1 | ❌ invisible | Focus ring = **Deep Sky 3px + 2px white gap** (9.5:1), lime only on dark backgrounds |

**Colour blindness:** our palette is mostly **blue plus light/dark contrast**, which holds up well for protanopia and deuteranopia (red-green, about 8% of men). The weak spots are anything that relies on **green vs. red**, or **lime vs. light blue** for tritanopia. Rule: **never use colour alone.** Every state also gets an icon, a text label or a pattern.

---

## 2. Token fixes (apply in Figma and code)

```css
/* apps/web/src/styles/tokens.css */
:root {
  --ink: #0D1747;  --ink-2: rgb(13 23 71 / .75);   /* secondary text, never below .75 */
  --sky-900: #0A35B8; --sky-700: #2457DB; --sky-500: #5B83EA; --sky-300: #A8BFF5; --sky-100: #E3EBFD;
  --lime: #EEF8B4; --paper: #F5F7FE; --white: #FFFFFF;
  /* status: HALO palette only, always paired with an icon + words */
  --alert-bg: var(--lime); --alert-fg: var(--ink);        /* "Check dose", warnings */
  --urgent-bg: var(--ink); --urgent-fg: var(--white);     /* "Call 911" screens; lime button */
  /* hero gradient: re-stopped so white large text stays ≥3:1 down to 68% */
  --hero: linear-gradient(180deg, #0A35B8 0%, #2F62E0 45%, #5579E6 68%, #C9D7FA 100%);
  --focus: 0 0 0 2px var(--white), 0 0 0 5px var(--sky-900);
  --chart-1: var(--sky-900); --chart-2: var(--sky-500); --chart-3: var(--lime); /* plus stripes + value labels, never colour alone */
  --text-scale: 1; --leading: 1.5; --measure: 72ch;
  font-size: calc(100% * var(--text-scale));   /* everything below uses rem */
}
```

---

## 3. Features: what we build and how

Each setting is stored on the **server** (so VoiceOS can change it), broadcast over the WebSocket and applied as a `data-*` attribute on `<html>`. It is also mirrored to `localStorage` so it survives reloads.

### 3.1 Text size: "Comfort" slider (MUST)
- 4 steps: **100% · 125% · 150% · 200%** → `data-text="1|1.25|1.5|2"` sets `--text-scale`.
- All type is `rem`; containers use `min-height`, never `height`. At 200% the board stacks below the canvas (CSS grid, `minmax`), so there's no horizontal scroll (WCAG 1.4.4 / 1.4.10).
- Minimum body size 16px, minimum label 14px (no 11–13px text in the app). Line height 1.5 and up.
- Voice: *"Make the text bigger"* → `set_accessibility({ textScale: "up" })`.

### 3.2 Reading mode (MUST, our most "healthcare" feature)
- `data-reading="on"`: hides the sidebar, toolbar and gradients. Shows the current card or note in **one centred column**, max **65ch**, 1.25× text, 1.7 line height, left-aligned (never justified), **Atkinson Hyperlegible** font (made by the Braille Institute for low-vision readers; free on Google Fonts).
- A **Read aloud** button on each card uses the browser's `speechSynthesis` API (no API key), highlights the sentence being read, and has pause/stop.
- Voice: *"Read this to me"* → `read_aloud({ cardId? })`. *"Exit reading mode."*

### 3.3 High contrast (MUST)
- `data-contrast="high"`: no gradients, no transparency, pure `#000`/`#FFF` + Deep Sky, 2px borders on every card and control, underlined links.
- Auto-enables with `@media (prefers-contrast: more)`. Also support Windows `@media (forced-colors: active)`: use system colours, don't fight them, keep focus outlines.

### 3.4 Colour vision modes (SHOULD)
- `data-vision="default|protan|deutan|tritan|mono"` swaps `--chart-*`, the status and tag colours (e.g. tritan: lime tag → `#FFD6E0`).
- **Always on, whatever the mode:** charts get value labels and **patterns** (stripes and dots via SVG `<pattern>`); tags have text; status has icons (✓ ! ✕).
- Test with Chrome DevTools → Rendering → *Emulate vision deficiencies* (all 4 types) before demo.

### 3.5 Reduced motion (MUST, cheap)
- `@media (prefers-reduced-motion: reduce)` plus the toggle `data-motion="reduce"`: no lasso glow pulse, no card slide-in (fade only, ≤150ms), no auto-scroll.

### 3.6 Circling without a mouse (MUST: WCAG 2.5.7 Dragging Movements)
The lasso is a drag gesture, which is hard with tremors, arthritis or a switch device. Two alternatives:
- **Keyboard:** every circle-able block is focusable (`tabindex="0"`, `data-halo-label`). **Tab** to it and press **C** (or Enter → "Circle this") to circle the whole block. **Esc** clears.
- **Voice:** *"Circle the chart"* → new MCP tool `circle_element({ query })` finds the block by its label and circles it. Halo can then be used **entirely hands-free**, which is the strongest accessibility story for VoiceOS.

### 3.7 Screen readers and captions (MUST)
- Board = `<section aria-label="Board">` with an `aria-live="polite"` region: *"New answer: Focus jumped after deep work moved to mornings."*
- Cards are `<article>` with real `<h3>` headings. Buttons are `<button>` with text, and icon-only buttons get an `aria-label`.
- The lasso `<canvas>` is `aria-hidden`; the selection tray announces *"Circled: Focus hours chart."*
- Circled images get **AI alt text** from the Claude vision call (add `altText` to the `/api/ask` response).
- **Captions:** the toast shows the transcript of what VoiceOS heard and the spoken answer as text, for Deaf and hard-of-hearing users. Toasts don't auto-dismiss in under 10s and pause on hover or focus (WCAG 2.2.1).

### 3.8 Health-safe content (MUST for a healthcare app)
- Claude system prompt: *"Use plain language (grade 6–8 reading level), short sentences, define medical terms. Never diagnose; suggest talking to a clinician for medical decisions."*
- A persistent small footer reads "Halo explains, it doesn't diagnose."
- Confirm before anything destructive ("Delete this card?") by voice and on screen.
- Health info stays local (localhost, `data.json`). Never put patient text in URLs or logs.

### 3.9 Dark / low-light mode (COULD)
- `prefers-color-scheme: dark` → Ink background, Paper text, Sky-500 accents. Check every pair again (≥4.5:1).

---

## 4. Contract additions (extends PLAN.md §4)

```ts
// shared type
export type A11ySettings = {
  textScale: 1 | 1.25 | 1.5 | 2;
  contrast: "default" | "high";
  vision: "default" | "protan" | "deutan" | "tritan" | "mono";
  reading: boolean;
  reducedMotion: boolean;
  dyslexiaFont: boolean;
};
```

| Method | Path | Body → Response |
|---|---|---|
| GET | `/api/a11y` | → `A11ySettings` |
| PATCH | `/api/a11y` | `Partial<A11ySettings>` (also accepts `textScale: "up" \| "down"`) → `A11ySettings` |

WebSocket: `{ type: "a11y.updated"; settings: A11ySettings }` and `{ type: "ui.circle"; selection: Selection }`.

New MCP tools (descriptions written for VoiceOS's tool picker):

| Tool | Args | Says back |
|---|---|---|
| `set_accessibility` | any `A11ySettings` field, `textScale` may be `"up"`/`"down"` | "Text is now 150%." |
| `read_aloud` | `cardId?` (default: newest card) | "Reading the latest answer." |
| `circle_element` | `query: string` | "Circled the focus hours chart." |
| `describe_screen` | – | Short spoken summary of the current view, for blind users |

---

## 5. Who does what (fits the 6-hour plan)

| When | Who | Task |
|---|---|---|
| 10:15 | **A** (web) | `tokens.css` + rem everywhere + focus ring from the first component. Retrofitting later costs 3× more |
| 11:30–12:30 | **B** (server) | `/api/a11y` + WS event · plain-language system prompt · `altText` in `/api/ask` |
| 11:30–12:30 | **C** (MCP) | `set_accessibility`, `circle_element`, `read_aloud` |
| 12:30–2:00 | **A** | Comfort panel (text size, contrast, reading mode, motion, vision) · keyboard circling · aria-live |
| 12:30–2:00 | **D** | Reading mode + Atkinson font + read aloud · chart patterns · CVD modes |
| 2:00–2:30 | **D** | **Accessibility QA** (§6) before feature freeze |

Priority if time runs out: **text size → keyboard/voice circling → aria-live → high contrast → reduced motion → reading mode → CVD modes → dark mode.**

## 6. QA checklist (15 minutes, before 2:30)

- [ ] `npx @axe-core/cli http://localhost:5173` (or the axe DevTools extension): 0 serious/critical issues
- [ ] Lighthouse Accessibility ≥ 95
- [ ] Unplug the mouse: circle, ask, save and change settings with **keyboard only**
- [ ] Browser zoom 200% and Comfort 200%: nothing clipped, no horizontal scroll
- [ ] DevTools → Emulate protanopia / deuteranopia / tritanopia / achromatopsia: every state still readable
- [ ] macOS VoiceOver (Cmd+F5): a new card is announced
- [ ] Turn on "Reduce motion" in OS settings: no sliding animations
- [ ] Full run **hands-free via VoiceOS**: "circle the chart" → "what is this?" → "make the text bigger" → "read it to me"

## 7. Demo beat (add to PLAN.md §7, ~15 s)

> *"Halo started as a healthcare tool, so it's built for everyone."* Without touching the mouse: **"Circle the chart"** → **"What does this mean?"** → **"Make the text bigger"** → **"Read it to me."** Then flip on colour-blind preview to show the chart patterns.

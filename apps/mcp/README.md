# apps/mcp — Halo VoiceOS integration

Local-mcp server (bun, stdio) with the 8 tools from `BUILD_PLAN.md` §4.4. Tools only call
`apps/server` over HTTP; they hold no state.

## How VoiceOS connects (hosted)

VoiceOS only accepts an MCP server URL ("Tell VoiceOS what to build" → paste URL → Generate), so the same
tools are also served by `apps/server` at **`https://<server>/mcp/<Halo code>`** (stateless Streamable HTTP,
see `apps/server/src/mcp.ts`). The code in the path is the user: get it from the Halo app's **Connect** page,
which shows the full link to paste. `/mcp` without a code uses the shared demo record.
Production: `https://halo-production-6a8a0409.up.railway.app/mcp/<code>`.

The stdio entry below (`server.ts`) is for local development; both register tools through `src/register.ts`.

## Run it

```bash
cd apps/mcp
bun install
bun verify.ts      # real MCP over stdio on fixture data: manifest/tool match, card caps, safety wording
```

`verify.ts` is hand-written; the SDK scaffold wasn't used. It does what the docs say the scaffold's
verify does, plus our own checks (env vars declared, confirmation binds, safety strings).
Also run the SDK validator once on the demo laptop:

```bash
bunx @voiceos/integration-sdk validate voiceos.integration.json
```

## Install in VoiceOS (demo laptop)

1. VoiceOS → Settings → Agent Mode → Integrations → **Install from folder** → pick `apps/mcp`.
2. Click **Reload** after every code change. Logs (our `console.error`) show in the integration log view.
3. Fallback: Settings → Custom Integrations → launch command `bun "/abs/path/to/apps/mcp/server.ts"`.

Never write to stdout in this folder. stdout is the MCP channel.

## Data source (`HALO_DATA_SOURCE` preference)

| Value | Behaviour |
|---|---|
| `auto` (default) | Calls `HALO_SERVER_URL`; if it can't connect, answers from the fixture and logs that once |
| `server` | Server only; if it's down, tools say "Halo isn't running on this computer…" |
| `fixture` | Fixture only (used by `verify.ts`) |

**Per-user (`HALO_USER_CODE` preference).** Each browser gets its own pairing code (Halo app → **Connect**). Paste that code into the `HALO_USER_CODE` preference: it is sent as `x-halo-user`, so VoiceOS answers from that user's papers and the matching browser tabs react. Empty = the shared demo record. To use the deployed server, set `HALO_SERVER_URL` to `https://halo-production-6a8a0409.up.railway.app` (already allowed in `permissions`).

If the server sets `HALO_DEMO_KEY`, set the same value in the `HALO_DEMO_KEY` preference: it is sent as `x-halo-key`, which the server requires on `/api/warnings/check`, `/api/voice-event` and `/api/summary`.

**Set it to `server` before rehearsals**, so a dead server can't hide behind fixture answers.

The fixture is `../../fixtures/record.json` (Dilan's) when it exists, else `fixtures/record.dev.json`
(a synthetic heart-failure sheet: carvedilol 12.5 mg on paper vs 25 mg on record).

## Assumptions to confirm with Dilan (§4.2)

- `GET /api/meds/:name` 404 body carries close matches as `matches` (we also accept `closeMatches` / `suggestions`).
- `POST /api/warnings/check` returns `matched` as full warning-sign items with `action`. We build the spoken
  sentence in the tool layer from the paper text and ignore the server's `says`.
- `POST /api/ask` may take up to 8 s; the tool waits 9.5 s.
- `POST /api/voice-event` is fire-and-forget (1.5 s timeout).

## Files

- `server.ts` registers tools and wraps every result as `{ ...facts, _voiceos_glance }`, then posts a voice event.
- `src/tools.ts` holds the 8 tools. Each returns `facts` (with a `say` sentence), card `blocks`, and the Voice-rail `event`.
- `src/glance.ts` has the block builders, which pre-trim to documented caps, and the validator.
- `src/backend.ts` has the HTTP client, offline/timeout errors and the auto fallback. `src/fixture.ts` is the local stand-in.
- `src/types.ts` mirrors §4.1. Switch it to `packages/shared/types.ts` when that lands.

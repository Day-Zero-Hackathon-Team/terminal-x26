# VoiceOS Integration Docs: Build Cheat Sheet

Nov 28, 2026 · Yusuf S · Live doc: https://claude.ai/artifact/PD6CYX42fD367AP6QhkaGv

## How it works

This comes from reading all 22 pages of the VoiceOS integration docs. Use `local-mcp` as a thin proxy to your deployed web app.

- The flow: speech, the agent picks one of your tools, a confirmation card appears for acting tools, your handler runs, a result card renders, and the model narrates from your JSON.
- The model never receives the card JSON. Put every fact in the JSON, not only in the card.
- `local-mcp` runs your server on the user's machine over stdio. It is the better-documented path.
- `remote-mcp` is a Streamable-HTTP server you host, and VoiceOS brokers auth. The docs do not explain how that auth works.
- Install is Settings, Agent Mode, Integrations, Install from folder. That is the only documented path. There is no git-URL install, and the cloud App Store is not live yet.

## Fastest ways to build

- **Studio shortcut.** The Integration Studio input accepts an MCP server URL or a launch command, which connects the server directly and skips the AI build. Unknown: whether you can then add confirmation cards in that path.
- **By hand.** Run `bunx @voiceos/integration-sdk init "Name"` with `--template` set to `confirm-and-send`, `fetch-and-show-list` or `background-task`. If the package is not available, run the SDK's `cli.ts` from a VoiceOS repository checkout.
- **Dev loop.** Edit, run `bun verify.ts`, then click **Reload** in the app. Your server's stderr is the log channel.
- **Validate early** on the Mac: `bunx @voiceos/integration-sdk validate voiceos.integration.json`.

## Pieces that fit our app

| Piece | What the docs say | How we use it |
| --- | --- | --- |
| `countdown` card | Live countdown to an ISO time via `until` | "Next dose in 2h 10m" ticking in the notch |
| `progress` ring | Default `max` is 100, not 1, so send 40 for 40% | Adherence ring |
| `list` card | Up to 6 rows, each with a badge `{text, tone}`; tone is good, bad or neutral | Red badge on an overdue dose |
| `triggerReminder` | Needs the `notify` permission; up to 3 buttons; handlers run in your server process | A "Taken" button that logs the dose to the dashboard. Remote-mcp behavior is undocumented, so use local-mcp |
| `asr.vocabulary` | Up to 50 terms, but the host honors about 10 unique terms or 1 KiB across enabled apps; Agent voice commands only | The 10 drug names from the demo case |
| Fast intents | 600 ms selection budget; abstain on multi-action or ambiguous requests; background tools excluded | "What's due tonight?" |
| Confirmation edits | On approval, the user's edited values replace what the agent proposed. Inputs: `textField`, `select`, `toggle`, `chips`, `passwordField` | Edit dose or time before `log_dose` runs |

## Constraints that bite

- **Q&A latency.** Sync tools should return well under 30 seconds, with about 8-second timeouts on your own fetches. The old app took 10 to 30 seconds per answer. Use a fast model, or make `ask_papers` a background tool, which needs both `execution.mode: "background"` and the `background` permission.
- **Silent card drops.** Over-cap and off-schema blocks are dropped silently, not truncated. Pre-trim strings: titles 60 characters, stat values 20.
- **Undeclared env vars are empty.** Declare every variable your code reads.
- **Hooks (skip).** The `transcript` and `dictation` hooks face extra scrutiny in share review, and the dictation budget is 250 ms. Not worth it today.

## Correction to the midnight starter

`permissions` is an **array** of objects, for example `{ "kind": "network", "domains": [...] }`, not the nested object the starter used. The starter also predates the 10:00 window, so ignore it either way.

## Not documented

- How remote-mcp auth works
- Whether Studio's direct-connect path supports confirmation cards
- Whether `triggerReminder` works over remote-mcp
- Windows differences

## Sources

- [VoiceOS docs: Build with code](https://docs.voiceos.com/integrations/build-with-code) and the related integration pages

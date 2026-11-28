// Registers the Halo tools on an MCP server. Shared by the local stdio entry (server.ts) and the hosted
// endpoint in apps/server (/mcp/<code>), which is what VoiceOS uses: it only takes an MCP server URL.
// Never write to stdout here: for the stdio entry it is the MCP channel. Log with console.error.

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { OfflineError, type Backend } from "./backend.ts";
import { glanceResult } from "./glance.ts";
import { TOOLS } from "./tools.ts";

export function registerHaloTools(server: McpServer, api: Backend, tag = "halo") {
  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      { title: tool.title, description: tool.description, inputSchema: tool.input },
      async (args: Record<string, unknown>) => {
        const started = Date.now();
        try {
          const out = await tool.run(args ?? {}, api);
          // Fire-and-forget: the Voice rail is nice to have, the spoken answer is not optional.
          api.voiceEvent({ tool: tool.name, ...out.event }).catch((e) => console.error(`[${tag}] voice-event failed: ${e?.message}`));
          console.error(`[${tag}] ${tool.name} ok in ${Date.now() - started} ms`);
          return { content: [{ type: "text" as const, text: JSON.stringify({ ...out.facts, ...glanceResult(out.blocks) }) }] };
        } catch (err: any) {
          console.error(`[${tag}] ${tool.name} failed in ${Date.now() - started} ms: ${err?.stack ?? err}`);
          // Throw an actionable, speakable message (VoiceOS surfaces it as the tool error).
          throw err instanceof OfflineError ? err : new Error(err?.message ?? "Something went wrong in Halo. Please try again.");
        }
      },
    );
  }
}

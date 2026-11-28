// Halo VoiceOS integration: local-mcp server over stdio.
// NEVER write to stdout here (it is the MCP channel). Log with console.error;
// it shows in VoiceOS's integration log view.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { makeBackend, OfflineError } from "./src/backend.ts";
import { glanceResult } from "./src/glance.ts";
import { TOOLS } from "./src/tools.ts";

const api = makeBackend();
const server = new McpServer({ name: "halo", version: "0.1.0" });

for (const tool of TOOLS) {
  server.registerTool(
    tool.name,
    { title: tool.title, description: tool.description, inputSchema: tool.input },
    async (args: Record<string, unknown>) => {
      const started = Date.now();
      try {
        const out = await tool.run(args ?? {}, api);
        // Fire-and-forget: the Voice rail is nice to have, the spoken answer is not optional.
        api.voiceEvent({ tool: tool.name, ...out.event }).catch((e) => console.error(`[halo] voice-event failed: ${e?.message}`));
        console.error(`[halo] ${tool.name} ok in ${Date.now() - started} ms`);
        return { content: [{ type: "text" as const, text: JSON.stringify({ ...out.facts, ...glanceResult(out.blocks) }) }] };
      } catch (err: any) {
        console.error(`[halo] ${tool.name} failed in ${Date.now() - started} ms: ${err?.stack ?? err}`);
        // Throw an actionable, speakable message (VoiceOS surfaces it as the tool error).
        throw err instanceof OfflineError ? err : new Error(err?.message ?? "Something went wrong in Halo. Please try again.");
      }
    },
  );
}

await server.connect(new StdioServerTransport());
console.error(`[halo] MCP server ready (${TOOLS.length} tools, source=${process.env.HALO_DATA_SOURCE || "auto"})`);

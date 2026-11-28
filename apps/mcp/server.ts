// Halo VoiceOS integration: local-mcp server over stdio (for local development).
// VoiceOS itself connects to the hosted endpoint instead: https://<server>/mcp/<your Halo code>.
// NEVER write to stdout here (it is the MCP channel). Log with console.error;
// it shows in VoiceOS's integration log view.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { makeBackend } from "./src/backend.ts";
import { registerHaloTools } from "./src/register.ts";
import { TOOLS } from "./src/tools.ts";

const server = new McpServer({ name: "halo", version: "0.1.0" });
registerHaloTools(server, makeBackend());

await server.connect(new StdioServerTransport());
console.error(`[halo] MCP server ready (${TOOLS.length} tools, source=${process.env.HALO_DATA_SOURCE || "auto"})`);

// Hosted MCP endpoint for VoiceOS, which only connects to an MCP server URL (no local integrations).
// Each user pastes https://<server>/mcp/<their Halo code>; the code in the path is the user (see users.ts).
// Stateless Streamable HTTP: every POST gets a fresh McpServer whose tools call this same server's
// REST API over loopback as that user, so the tools stay exactly the ones in apps/mcp.

import type { Express, Request, Response } from "express";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { HttpBackend } from "../../mcp/src/backend.ts";
import { registerHaloTools } from "../../mcp/src/register.ts";
import { DEMO_USER, normalizeCode } from "./users.js";

export function mountMcp(app: Express, opts: { port: number; demoKey: string }) {
  const self = `http://127.0.0.1:${opts.port}`;

  const handle = async (req: Request, res: Response, user: string) => {
    const server = new McpServer({ name: "halo", version: "0.1.0" });
    registerHaloTools(server, new HttpBackend(self, opts.demoKey, user === DEMO_USER ? "" : user), "halo-mcp");
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    try {
      await server.connect(transport);
      await transport.handleRequest(req, res, req.body);
    } catch (e) {
      console.error("[mcp] request failed:", e);
      if (!res.headersSent) res.status(500).json({ jsonrpc: "2.0", error: { code: -32603, message: "Internal error" }, id: null });
    }
  };

  // Stateless: no server-to-client stream (GET) and no sessions to end (DELETE).
  const notAllowed = (_req: Request, res: Response) =>
    res.status(405).set("Allow", "POST").json({ jsonrpc: "2.0", error: { code: -32000, message: "Method not allowed" }, id: null });

  app.post("/mcp", (req, res) => handle(req, res, DEMO_USER));
  app.post("/mcp/:code", (req, res) => {
    const code = normalizeCode(req.params.code);
    if (!code) return res.status(404).json({ error: "bad_user_code" });
    return handle(req, res, code);
  });
  app.get(["/mcp", "/mcp/:code"], notAllowed);
  app.delete(["/mcp", "/mcp/:code"], notAllowed);
}

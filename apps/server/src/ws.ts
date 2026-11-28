import type { Server } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import type { WsEvent } from "@halo/shared";
import { DEMO_USER, userFrom } from "./users.js";

let wss: WebSocketServer | null = null;
const owner = new WeakMap<WebSocket, string>();

/** Browsers connect to /ws?u=<code>; each socket only hears its own user's events. */
export function attachWs(server: Server) {
  wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", (ws, req) => {
    const u = userFrom(undefined, new URL(req.url ?? "/ws", "http://x").searchParams.get("u") ?? undefined);
    if (u === null) return ws.close(4400, "bad_user_code");
    owner.set(ws, u ?? DEMO_USER);
    console.log(`[ws] browser connected (${u ? "paired" : "demo"})`);
  });
}

export function broadcast(user: string, event: WsEvent) {
  if (!wss) return;
  const msg = JSON.stringify(event);
  for (const c of wss.clients) if (c.readyState === WebSocket.OPEN && owner.get(c) === user) c.send(msg);
}

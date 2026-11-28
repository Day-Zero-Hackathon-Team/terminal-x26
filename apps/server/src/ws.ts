import type { Server } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import type { WsEvent } from "@dayone/shared";

let wss: WebSocketServer | null = null;

export function attachWs(server: Server) {
  wss = new WebSocketServer({ server, path: "/ws" });
  wss.on("connection", () => console.log("[ws] browser connected"));
}

export function broadcast(event: WsEvent) {
  if (!wss) return;
  const msg = JSON.stringify(event);
  for (const c of wss.clients) if (c.readyState === WebSocket.OPEN) c.send(msg);
}

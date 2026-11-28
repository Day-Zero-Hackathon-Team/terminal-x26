import type { WsEvent } from "../types";
import { wsUrl } from "./api";
import { normalizeEvent } from "./normalize";

export type WsStatus = "connecting" | "open" | "closed";

/** Connects to the server's WebSocket and reconnects with backoff. Returns a disconnect function. */
export function connectWs(onEvent: (e: WsEvent) => void, onStatus: (s: WsStatus) => void): () => void {
  let ws: WebSocket | null = null;
  let stopped = false;
  let retry = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const open = () => {
    if (stopped) return;
    onStatus("connecting");
    ws = new WebSocket(wsUrl());
    ws.onopen = () => {
      retry = 0;
      onStatus("open");
    };
    ws.onmessage = (msg) => {
      try {
        normalizeEvent(JSON.parse(String(msg.data))).forEach(onEvent);
      } catch {
        /* ignore malformed frames */
      }
    };
    ws.onclose = () => {
      onStatus("closed");
      if (!stopped) timer = setTimeout(open, Math.min(8_000, 500 * 2 ** retry++));
    };
    ws.onerror = () => ws?.close();
  };

  open();
  return () => {
    stopped = true;
    clearTimeout(timer);
    ws?.close();
  };
}

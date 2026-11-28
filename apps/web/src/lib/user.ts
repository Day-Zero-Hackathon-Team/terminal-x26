// This browser's Halo pairing code (no accounts: the code is the user). The server keeps one record per code,
// and the same code typed into the Halo VoiceOS preference lets voice questions reach this record.

const KEY = "halo.code";
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** "k7qm 3xpa 9d2f" → "K7QM-3XPA-9D2F"; anything that isn't a code → null. Same rules as the server. */
export function normalizeCode(raw: string): string | null {
  const s = raw.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
  if (s.length !== 12 || [...s].some((c) => !ALPHABET.includes(c))) return null;
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}

export function userCode(): string | null {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function setUserCode(code: string) {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    /* private mode: the code lasts for this tab only */
  }
}

/** The MCP server URL to paste into VoiceOS ("Tell VoiceOS what to build"): answers come from this code's papers. */
export function voiceosUrl(serverUrl: string, code: string): string {
  return `${serverUrl}/mcp/${encodeURIComponent(code)}`;
}

/** A link that opens Halo on another device (e.g. the phone that photographs the papers) as the same user. */
export function pairLink(code: string): string {
  return `${location.origin}/?pair=${encodeURIComponent(code)}`;
}

/**
 * Before the app loads anything: take a code from `?pair=` if the link had one, otherwise keep the stored code,
 * otherwise ask the server for a new one. If the server can't be reached, the app runs as the shared demo user.
 */
export async function ensureUserCode(serverUrl: string): Promise<void> {
  const url = new URL(location.href);
  const fromLink = url.searchParams.get("pair");
  if (fromLink !== null) {
    const code = normalizeCode(fromLink);
    if (code) setUserCode(code);
    url.searchParams.delete("pair");
    history.replaceState(history.state, "", url.pathname + url.search + url.hash);
  }
  if (userCode()) return;
  try {
    const res = await fetch(serverUrl + "/api/pair", { method: "POST", signal: AbortSignal.timeout(4_000) });
    const { code } = (await res.json()) as { code?: string };
    const ok = code && normalizeCode(code);
    if (ok) setUserCode(ok);
  } catch {
    /* offline: demo user */
  }
}

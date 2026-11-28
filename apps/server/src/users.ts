// Per-user pairing codes. No accounts: a code like "K7QM-3XPA-9D2F" is the user. The web app gets one
// from POST /api/pair and shows it; the user types the same code into the Halo VoiceOS preference.
// Requests carry it as `x-halo-user` (or `?u=` for links and the WebSocket). No code = the shared demo user.

import { createHash, randomBytes } from "node:crypto";
import type { RequestHandler } from "express";

export const DEMO_USER = "demo";

// Crockford base32: no I, L, O or U, so codes survive being read aloud or typed.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const LEN = 12; // 60 bits

export function newCode(): string {
  const bytes = randomBytes(LEN);
  let s = "";
  for (const b of bytes) s += ALPHABET[b & 31];
  return format(s);
}

const format = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;

/** "k7qm 3xpa 9d2f", "K7QM-3XPA-9D2F" → "K7QM-3XPA-9D2F"; anything else → null. */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const s = raw
    .toUpperCase()
    .replace(/[^0-9A-Z]/g, "")
    .replace(/O/g, "0")
    .replace(/[IL]/g, "1");
  if (s.length !== LEN || [...s].some((c) => !ALPHABET.includes(c))) return null;
  return format(s);
}

/** File-safe id for a user's state file, so file names don't reveal codes. */
export function userKey(user: string): string {
  return user === DEMO_USER ? DEMO_USER : createHash("sha256").update(user).digest("hex").slice(0, 20);
}

/** Who is asking: from `x-halo-user` or `?u=`. A malformed code is a 400, not a silent fall-through to demo. */
export function userFrom(header: unknown, query: unknown): string | null | undefined {
  const raw = (typeof header === "string" && header.trim()) || (typeof query === "string" && query.trim()) || "";
  if (!raw) return undefined; // nothing sent → demo
  return normalizeCode(raw); // null = sent but invalid
}

declare global {
  namespace Express {
    interface Locals {
      user: string;
    }
  }
}

export const withUser: RequestHandler = (req, res, next) => {
  const u = userFrom(req.get("x-halo-user"), req.query.u);
  if (u === null) return res.status(400).json({ error: "bad_user_code" });
  res.locals.user = u ?? DEMO_USER;
  next();
};

import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import type { DischargeRecord, DoseLog } from "@halo/shared";
import { DEMO_USER, userKey } from "./users.js";

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(here, "../../..");

// BUILD_PLAN 4.4: state lives next to the DBs (/data on Railway, ./data/db locally).
// The shared demo user keeps the original state.json; each paired user gets users/<key>.json.
export const DB_DIR = resolve(ROOT, process.env.DB_DIR ?? "./data/db");
const USERS_DIR = resolve(DB_DIR, "users");

export type State = { record: DischargeRecord | null; doses: DoseLog[] };

const fileFor = (user: string) => (user === DEMO_USER ? resolve(DB_DIR, "state.json") : resolve(USERS_DIR, `${userKey(user)}.json`));

function fixture(): DischargeRecord {
  return JSON.parse(readFileSync(resolve(ROOT, "fixtures/record.json"), "utf8"));
}

function load(user: string): State {
  const file = fileFor(user);
  if (existsSync(file)) {
    const saved = JSON.parse(readFileSync(file, "utf8")) as State;
    // Ignore a saved record from before the 5.1 contract (no `sections`).
    if (saved.record && Array.isArray(saved.record.sections)) return saved;
  }
  // Preload the heart-failure sample so the demo never waits on ingest.
  // TODO(dilan): replace with a real pipeline run on data/samples/heart-failure.txt once it works.
  return { record: fixture(), doses: [] };
}

const cache = new Map<string, State>();

/** One user's record and dose log, loaded from disk on first use. */
export function stateFor(user: string): State {
  let s = cache.get(user);
  if (!s) cache.set(user, (s = load(user)));
  return s;
}

export function save(user: string) {
  const file = fileFor(user);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(stateFor(user), null, 2));
}

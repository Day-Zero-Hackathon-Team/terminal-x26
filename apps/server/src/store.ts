import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import type { DischargeRecord, DoseLog } from "@halo/shared";

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(here, "../../..");

// BUILD_PLAN 4.4: state.json lives next to the DBs (/data on Railway, ./data/db locally).
export const DB_DIR = resolve(ROOT, process.env.DB_DIR ?? "./data/db");
const STATE_FILE = resolve(DB_DIR, "state.json");

type State = { record: DischargeRecord | null; doses: DoseLog[] };

function fixture(): DischargeRecord {
  return JSON.parse(readFileSync(resolve(ROOT, "fixtures/record.json"), "utf8"));
}

function load(): State {
  if (existsSync(STATE_FILE)) {
    const saved = JSON.parse(readFileSync(STATE_FILE, "utf8")) as State;
    // Ignore a saved record from before the 5.1 contract (no `sections`).
    if (saved.record && Array.isArray(saved.record.sections)) return saved;
  }
  // Preload the heart-failure sample so the demo never waits on ingest.
  // TODO(dilan): replace with a real pipeline run on data/samples/heart-failure.txt once it works.
  return { record: fixture(), doses: [] };
}

export const state: State = load();

export function save() {
  mkdirSync(DB_DIR, { recursive: true });
  writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
}

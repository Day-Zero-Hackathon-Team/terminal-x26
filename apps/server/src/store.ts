import { readFileSync, existsSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import type { DischargeRecord, DoseLog } from "@dayone/shared";

const here = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(here, "../../..");
const DATA_FILE = resolve(here, "../data.json");

type State = { record: DischargeRecord | null; doses: DoseLog[] };

function load(): State {
  if (existsSync(DATA_FILE)) return JSON.parse(readFileSync(DATA_FILE, "utf8"));
  // Preload the demo sheet so the demo never waits on ingest.
  // TODO: swap the fixture for a real ingest of data/samples/heart-failure.txt once extraction works.
  const record = JSON.parse(readFileSync(resolve(ROOT, "fixtures/record.json"), "utf8"));
  return { record, doses: [] };
}

export const state: State = load();

export function save() {
  writeFileSync(DATA_FILE, JSON.stringify(state, null, 2));
}

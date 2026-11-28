// npm run db:seed [-- --only drugs|terms|hospital] [--force]
// Builds any missing reference DB into DB_DIR (default ./data/db; /data on Railway).

import { DB_KEYS, type DbKey, resolveDbDir, seedMissing } from "../src/seed.js";

const args = process.argv.slice(2);
const force = args.includes("--force");
const i = args.indexOf("--only");
const only = i >= 0 ? (args[i + 1] ?? "").split(",").filter(Boolean) : undefined;
if (only?.some((k) => !DB_KEYS.includes(k as DbKey))) {
  console.error(`--only takes ${DB_KEYS.join(" | ")}`);
  process.exit(2);
}

const dir = resolveDbDir();
console.log(`Seeding into ${dir}${force ? " (force)" : ""}`);
const results = await seedMissing({ dir, only: only as DbKey[] | undefined, force });
console.log(results);
if (Object.values(results).some((r) => r?.startsWith("failed"))) process.exit(1);

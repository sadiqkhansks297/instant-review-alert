#!/usr/bin/env node
/**
 * Phase L handshake — all external links must be green before Phase A.
 * Usage: node execution/probes/run-all.mjs
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { rootDir } from "./_env.mjs";
import { probeScrapeDo } from "./scrape-do.mjs";
import { probeDeepSeek } from "./deepseek.mjs";
import { probeSupabase } from "./supabase.mjs";
import { probeSupabaseAuth } from "./supabase-auth.mjs";
import { probeSupabaseExtensions } from "./supabase-extensions.mjs";

const results = {
  at: new Date().toISOString(),
  scrape_do: await probeScrapeDo(),
  deepseek: await probeDeepSeek(),
  supabase: await probeSupabase(),
  supabase_auth: await probeSupabaseAuth(),
  supabase_extensions: await probeSupabaseExtensions(),
};

const blocking = ["scrape_do", "deepseek", "supabase", "supabase_auth"];
const allGreen = blocking.every((k) => results[k].ok);

results.summary = {
  all_blocking_green: allGreen,
  blocking,
  warnings: [
    !results.supabase_extensions.pgvector?.ready && "pgvector: run execution/probes/sql/enable-extensions.sql",
    "pg_cron: enable in dashboard, schedule in Phase T",
    "edge_functions: deploy in Phase T",
  ].filter(Boolean),
};

const outDir = path.join(rootDir, ".tmp");
fs.mkdirSync(outDir, { recursive: true });
const reportPath = path.join(outDir, "link-report.json");
fs.writeFileSync(reportPath, JSON.stringify(results, null, 2));

console.log(JSON.stringify(results.summary, null, 2));
console.log(`\nFull report: ${reportPath}`);

for (const [name, r] of Object.entries(results)) {
  if (name === "summary" || name === "at") continue;
  const icon = r.ok ? "✓" : "✗";
  console.log(`${icon} ${name}${r.error ? ` — ${r.error}` : ""}`);
}

process.exit(allGreen ? 0 : 1);

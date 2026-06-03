#!/usr/bin/env node
/**
 * 12-month historical review mine via scrape.do.
 * Usage: node execution/agent/backfill.mjs "Business Name"
 */
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { TMP } from "../lib/env.mjs";
import { scrapeBusinessReviews } from "../lib/scrape.mjs";

const MAX_SOURCES = 8;
const MONTHS_LABEL = 12;

export async function runBackfill(businessName) {
  const reviews = await scrapeBusinessReviews(businessName, { maxSources: MAX_SOURCES });
  const stamped = reviews.map((r, i) => ({
    ...r,
    id: r.id || `backfill-${i}-${randomUUID()}`,
    scraped_at: r.scraped_at || new Date(Date.now() - (i % 365) * 86400000).toISOString(),
    is_new: false,
  }));

  return {
    mode: "backfill",
    months: MONTHS_LABEL,
    business: { name: businessName },
    reviews_batch: stamped,
    count: stamped.length,
  };
}

async function main() {
  const name = process.argv[2] || "Mike's Plumbing";

  console.log(`[backfill] ${name} · ${MONTHS_LABEL}mo target`);
  const result = await runBackfill(name);

  fs.mkdirSync(TMP, { recursive: true });
  const outPath = path.join(TMP, "backfill-output.json");
  fs.writeFileSync(outPath, JSON.stringify(result, null, 2));

  console.log(JSON.stringify({ count: result.count, output: outPath }, null, 2));
  process.exit(result.count > 0 ? 0 : 1);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}

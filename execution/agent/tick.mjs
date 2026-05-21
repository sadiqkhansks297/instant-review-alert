#!/usr/bin/env node
/**
 * Run one agent tick. Usage:
 *   node execution/agent/tick.mjs
 *   node execution/agent/tick.mjs --file .tmp/sample-tick-input.json
 *   node execution/agent/tick.mjs --skills
 */
import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { ROOT, TMP } from "../lib/env.mjs";
import { routeTick } from "./router.mjs";

function sampleInput() {
  const reviews = [];
  const samples = [
    ["Google", 1, "Two hour wait, very frustrated."],
    ["Yelp", 5, "Best haircut in years."],
    ["Nextdoor", 2, "Quoted $200, charged $580."],
    ["Facebook", 4, "Friendly staff."],
    ["Trustpilot", 5, "Highly recommend."],
    ["BBB", 2, "Hard to reach by phone."],
    ["Craigslist", 1, "Never showed up."],
    ["OfferUp", 3, "Product broke in a week."],
    ["Google", 2, "Long line every visit."],
    ["Yelp", 1, "Rude staff at counter."],
    ["Nextdoor", 3, "Okay but slow."],
    ["Google", 4, "Great when not busy."],
  ];
  for (let i = 0; i < samples.length; i++) {
    const [source, stars, text] = samples[i];
    reviews.push({
      id: `sample-${i}`,
      source,
      stars,
      text,
      reviewer_name: "Reviewer",
      scraped_at: new Date(Date.now() - i * 86400000).toISOString(),
      is_new: i < 3,
    });
  }
  return {
    tick_id: randomUUID(),
    tick_at: new Date().toISOString(),
    mode: "tick",
    business: { id: randomUUID(), name: "Mike's Plumbing", zip: "11201", industry: "plumbing" },
    reviews_batch: reviews,
    memory: {
      last_snapshot: { taken_at: new Date().toISOString(), metrics: {} },
      top_themes: [{ phrase: "long wait", count: 4, polarity: -0.5, velocity_w_w: 0.2 }],
      baseline: { avg_stars_30d: 3.8, avg_stars_90d: 4.0, velocity_per_day: 0.4, review_count_total: 40 },
      open_predictions: [],
    },
    sources_enabled: ["Google", "Yelp", "Nextdoor"],
  };
}

async function main() {
  const args = process.argv.slice(2);
  const fileArg = args.find((a) => a.startsWith("--file="))?.split("=")[1];
  const useSkills = args.includes("--skills");

  let input;
  if (fileArg) {
    input = JSON.parse(fs.readFileSync(path.resolve(ROOT, fileArg), "utf8"));
  } else {
    input = sampleInput();
  }

  const out = await routeTick(input, { skillsEnabled: useSkills });

  fs.mkdirSync(TMP, { recursive: true });
  const outPath = path.join(TMP, "tick-output.json");
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));

  console.log(JSON.stringify({
    refused: out.refused ?? false,
    prediction_cards: out.prediction_cards?.length ?? 0,
    alerts: out.alerts?.length ?? 0,
    metric_count: out.analytics_snapshot?.metric_count ?? 0,
    agent_log_skills: out.agent_log?.map((l) => l.skill) ?? [],
    output: outPath,
  }, null, 2));

  process.exit(out.refused ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

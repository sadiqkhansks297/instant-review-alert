/**
 * Multi-platform review scraper. Targets 100+ reviews per scan when sources permit.
 * Each platform extractor lives in lib/scrapers/*.mjs. This file orchestrates them,
 * dedupes by stable id, and respects a hard cap.
 */
import { getEnv } from "./env.mjs";
import { scrapeTrustpilot } from "./scrapers/trustpilot.mjs";
import { scrapeBBB } from "./scrapers/bbb.mjs";
import { scrapeYelp } from "./scrapers/yelp.mjs";
import { scrapeGoogle } from "./scrapers/google.mjs";
import { scrapeTripadvisor } from "./scrapers/tripadvisor.mjs";

const PLATFORMS = [
  { id: "trustpilot", label: "Trustpilot", fn: (n, z) => scrapeTrustpilot(n, z, { maxPages: 5 }), weight: 1 },
  { id: "google", label: "Google", fn: (n, z) => scrapeGoogle(n, z), weight: 1 },
  { id: "yelp", label: "Yelp", fn: (n, z) => scrapeYelp(n, z, { maxPages: 4 }), weight: 1 },
  { id: "bbb", label: "BBB", fn: (n, z) => scrapeBBB(n, z, { maxPages: 3 }), weight: 1 },
  { id: "tripadvisor", label: "Tripadvisor", fn: (n, z) => scrapeTripadvisor(n, z, { maxPages: 4 }), weight: 1 },
];

const SOURCES = [
  { id: "google", label: "Google" },
  { id: "yelp", label: "Yelp" },
  { id: "trustpilot", label: "Trustpilot" },
  { id: "bbb", label: "BBB" },
  { id: "facebook", label: "Facebook" },
  { id: "nextdoor", label: "Nextdoor" },
  { id: "craigslist", label: "Craigslist" },
  { id: "offerup", label: "OfferUp" },
];

export { SOURCES };

export { fetchHtml as scrapeDoFetch } from "./scrapers/_base.mjs";

function dedupe(rows) {
  const seen = new Map();
  for (const r of rows) {
    if (!seen.has(r.id)) seen.set(r.id, r);
  }
  return [...seen.values()];
}

/**
 * Scrape across all enabled platforms with pagination, dedupe, and graceful failure.
 * @returns {Promise<Array>} review rows: { id, source, stars, text, reviewer_name, scraped_at }
 */
export async function scrapeBusinessReviews(businessName, zip, { maxSources = 5, target = 100, cap = 300 } = {}) {
  const token = getEnv().SCRAPE_DO_API_KEY;
  if (!token || token.includes("YOUR_")) return [];

  const order = PLATFORMS.slice(0, maxSources);
  const all = [];
  const meta = [];

  await Promise.all(
    order.map(async (p) => {
      const t0 = Date.now();
      try {
        const rows = await p.fn(businessName, zip);
        all.push(...rows);
        meta.push({ source: p.label, ok: true, count: rows.length, ms: Date.now() - t0 });
      } catch (err) {
        meta.push({ source: p.label, ok: false, error: err.message, ms: Date.now() - t0 });
      }
    }),
  );

  const deduped = dedupe(all)
    .sort((a, b) => new Date(b.scraped_at) - new Date(a.scraped_at))
    .slice(0, cap);

  deduped._meta = meta;
  deduped._target_hit = deduped.length >= target;

  if (process.env.SCRAPE_DEBUG) {
    console.log(`[scrape] ${businessName} ${zip} → ${deduped.length} unique (target ${target})`, meta);
  }

  return deduped;
}

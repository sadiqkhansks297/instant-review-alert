import { scrapeFromUrls } from "../../execution/lib/scrape-urls.mjs";
import { sanitizeReview, groupByTimeline, dedupeReviews } from "../../execution/lib/sanitize.mjs";
import { mineAllPatterns } from "../../execution/skills/mine-patterns.mjs";
import { hashUrls, getCachedReport, saveCachedReport } from "./cache.js";

const inFlight = new Map();

export async function runAnalyze(urls, supabase) {
  const cleanUrls = urls.filter(Boolean).slice(0, 3);
  const urlHash = hashUrls(cleanUrls);

  const cached = await getCachedReport(supabase, urlHash);
  if (cached && (cached.review_count ?? 0) > 0) {
    return { ...cached, cached: true, url_hash: urlHash };
  }

  if (inFlight.has(urlHash)) {
    return inFlight.get(urlHash);
  }

  const promise = (async () => {
    try {
      return await runAnalyzeUncached(cleanUrls, urlHash, supabase);
    } finally {
      inFlight.delete(urlHash);
    }
  })();
  inFlight.set(urlHash, promise);
  return promise;
}

async function runAnalyzeUncached(cleanUrls, urlHash, supabase) {
  const scraped = await scrapeFromUrls(cleanUrls, { target: 300 });
  const reviews = dedupeReviews(
    scraped.map((r) => sanitizeReview(r, r.source_url)).filter(Boolean),
  );
  const timelines = groupByTimeline(reviews);

  const patterns = await mineAllPatterns(reviews, timelines);

  const report = {
    success: true,
    urls: cleanUrls,
    url_hash: urlHash,
    review_count: reviews.length,
    reviews: reviews.slice(0, 200),
    scrape_meta: scraped._meta ?? [],
    predictive_sentiment_trends: patterns.predictive_sentiment_trends,
    emerging_positive_clusters: patterns.emerging_positive_clusters,
    emerging_negative_spikes: patterns.emerging_negative_spikes,
    pattern_count: patterns.pattern_count,
    buckets_meta: patterns.buckets_meta,
    generated_at: new Date().toISOString(),
    cached: false,
  };

  if (reviews.length > 0) {
    await saveCachedReport(supabase, urlHash, cleanUrls, report);
  }
  return report;
}


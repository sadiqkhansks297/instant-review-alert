/**
 * Scheduled tick orchestration — shared by Express internal route and Edge Functions.
 */
import { randomUUID } from "crypto";
import { routeTick } from "./router.mjs";
import { resolvePredictions } from "./resolve-predictions.mjs";
import { scrapeBusinessReviews } from "../lib/scrape.mjs";

const SOURCES = ["Google", "Yelp", "Nextdoor", "Craigslist", "Facebook", "Trustpilot", "BBB", "OfferUp"];

export async function loadBusinessMemory(sb, businessId) {
  const [{ data: snap }, { data: themes }, { data: preds }, { data: reviews }] = await Promise.all([
    sb.from("analytics_snapshots").select("taken_at, metrics").eq("business_id", businessId).order("taken_at", { ascending: false }).limit(1).maybeSingle(),
    sb.from("theme_timeseries").select("phrase, mention_count, polarity, velocity_w_w, ts").eq("business_id", businessId).order("ts", { ascending: false }).limit(50),
    sb.from("predictions").select("id, kind, made_at, horizon_days, status").eq("business_id", businessId).eq("status", "open"),
    sb.from("reviews").select("stars, scraped_at").eq("business_id", businessId).order("scraped_at", { ascending: false }).limit(200),
  ]);

  const stars = (reviews ?? []).map((r) => r.stars).filter((s) => s != null);
  const avg = stars.length ? stars.reduce((a, b) => a + b, 0) / stars.length : 0;
  const recent30 = (reviews ?? []).filter((r) => Date.now() - new Date(r.scraped_at).getTime() < 30 * 86400000);
  const avg30 = recent30.length ? recent30.reduce((a, r) => a + r.stars, 0) / recent30.length : avg;

  const topMap = new Map();
  for (const t of themes ?? []) {
    if (!topMap.has(t.phrase)) {
      topMap.set(t.phrase, {
        phrase: t.phrase,
        count: t.mention_count ?? 1,
        polarity: t.polarity ?? 0,
        velocity_w_w: t.velocity_w_w ?? 0,
      });
    }
  }

  return {
    last_snapshot: snap ? { taken_at: snap.taken_at, metrics: snap.metrics ?? {} } : { taken_at: new Date().toISOString(), metrics: {} },
    top_themes: [...topMap.values()].slice(0, 10),
    baseline: {
      avg_stars_30d: Math.round(avg30 * 100) / 100,
      avg_stars_90d: Math.round(avg * 100) / 100,
      velocity_per_day: Math.max(0.1, (reviews?.length ?? 0) / 90),
      review_count_total: reviews?.length ?? 0,
    },
    open_predictions: (preds ?? []).map((p) => ({ id: p.id, kind: p.kind, made_at: p.made_at, horizon_days: p.horizon_days })),
  };
}

export async function persistTickOutput(sb, businessId, tickOut) {
  const runId = randomUUID();
  const started = new Date().toISOString();

  await sb.from("agent_runs").insert({
    id: runId,
    business_id: businessId,
    started_at: started,
    reviews_scanned: tickOut._review_count ?? 0,
    status: tickOut.refused ? "refused" : "completed",
    error: tickOut.reason ?? null,
    ended_at: new Date().toISOString(),
  });

  if (tickOut.analytics_snapshot?.metrics) {
    await sb.from("analytics_snapshots").insert({
      business_id: businessId,
      taken_at: tickOut.tick_at ?? started,
      metrics: tickOut.analytics_snapshot.metrics,
    });
  }

  const themes = tickOut.analytics_snapshot?.metrics?.themes?.top_phrases ?? [];
  for (const t of themes.slice(0, 15)) {
    await sb.from("theme_timeseries").insert({
      business_id: businessId,
      phrase: t.phrase,
      mention_count: t.count ?? 1,
      polarity: t.polarity ?? 0,
      velocity_w_w: t.velocity_w_w ?? 0,
    });
  }

  const cards = tickOut._all_predictions ?? tickOut.prediction_cards ?? [];
  if (cards.length) {
    const rows = cards.map((p) => ({
      id: p.id,
      business_id: businessId,
      made_at: p.made_at,
      kind: p.kind,
      horizon_days: p.horizon_days ?? 7,
      value: p.value ?? {},
      confidence: p.confidence ?? 0,
      lead_time_days: p.lead_time_days ?? 7,
      drivers: p.drivers ?? [],
      narrative: p.narrative ?? "",
      evidence_ids: p.evidence_ids ?? [],
      status: p.status ?? "open",
    }));
    await sb.from("predictions").upsert(rows, { onConflict: "id" });
  }

  for (const a of tickOut.alerts ?? []) {
    await sb.from("review_alerts").insert({
      business_id: businessId,
      review_id: a.review_id ?? null,
      severity: a.severity ?? "medium",
      message: a.message,
      source: a.source ?? null,
      stars: a.stars ?? null,
      excerpt: a.excerpt ?? null,
    });
  }

  await sb.from("businesses").update({ last_scanned_at: new Date().toISOString() }).eq("id", businessId);
}

/**
 * @param {import('@supabase/supabase-js').SupabaseClient} sb
 */
export async function runBusinessTick(sb, businessId, { skillsEnabled = false, scrape = true, maxSources = 4, target = 100 } = {}) {
  const { data: business, error } = await sb.from("businesses").select("*").eq("id", businessId).single();
  if (error || !business) {
    return { refused: true, reason: "unknown_business", prediction_cards: [] };
  }

  let reviews = [];
  if (scrape) {
    try {
      const scraped = await scrapeBusinessReviews(business.name, business.zip, { maxSources, target });
      reviews = scraped.map((r, i) => ({
        id: r.id || `tick-${i}-${randomUUID()}`,
        source: r.source,
        stars: r.stars,
        text: r.text,
        reviewer_name: r.reviewer_name ?? r.reviewer ?? null,
        scraped_at: r.scraped_at ?? new Date().toISOString(),
        is_new: true,
      }));
    } catch (e) {
      return { refused: true, reason: "scrape_total_failure", detail: e.message, prediction_cards: [] };
    }
  } else {
    const { data: rows } = await sb
      .from("reviews")
      .select("id, source, stars, review_text, reviewer_name, scraped_at")
      .eq("business_id", businessId)
      .order("scraped_at", { ascending: false })
      .limit(100);
    reviews = (rows ?? []).map((r) => ({
      id: r.id,
      source: r.source,
      stars: r.stars,
      text: r.review_text,
      reviewer_name: r.reviewer_name,
      scraped_at: r.scraped_at,
      is_new: false,
    }));
  }

  const memory = await loadBusinessMemory(sb, businessId);
  const input = {
    tick_id: randomUUID(),
    tick_at: new Date().toISOString(),
    mode: "tick",
    business: {
      id: business.id,
      user_id: business.user_id,
      name: business.name,
      zip: business.zip,
      industry: business.industry,
      created_at: business.created_at,
    },
    reviews_batch: reviews,
    memory,
    sources_enabled: SOURCES,
  };

  const tickOut = await routeTick(input, { skillsEnabled });
  tickOut._review_count = reviews.length;

  if (!tickOut.refused) {
    await persistTickOutput(sb, businessId, tickOut);
    await resolvePredictions(sb, businessId);
  }

  return tickOut;
}

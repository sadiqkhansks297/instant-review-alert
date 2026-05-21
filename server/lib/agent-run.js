import { randomUUID } from "crypto";

/**
 * Bridge: Express server → execution/agent router (ESM).
 */
export async function runAgentTick({ business, reviews, memory = {}, useSkills = true }) {
  const { routeTick } = await import("../../execution/agent/router.mjs");

  const input = {
    tick_id: randomUUID(),
    tick_at: new Date().toISOString(),
    mode: "tick",
    business: {
      id: business.id || randomUUID(),
      user_id: business.user_id ?? null,
      name: business.name,
      zip: business.zip,
      industry: business.industry ?? null,
      created_at: business.created_at ?? new Date().toISOString(),
    },
    reviews_batch: reviews.map((r) => ({
      id: String(r.id),
      source: r.source,
      stars: r.stars,
      text: r.text || r.review_text,
      reviewer_name: r.reviewer ?? r.reviewer_name ?? null,
      scraped_at: r.scraped_at ?? new Date().toISOString(),
      is_new: r.is_new !== false,
    })),
    memory: {
      last_snapshot: memory.last_snapshot ?? { taken_at: new Date().toISOString(), metrics: {} },
      top_themes: memory.top_themes ?? [],
      baseline: memory.baseline ?? {
        avg_stars_30d: 0,
        avg_stars_90d: 0,
        velocity_per_day: 0,
        review_count_total: reviews.length,
      },
      open_predictions: memory.open_predictions ?? [],
    },
    sources_enabled: ["Google", "Yelp", "Nextdoor", "Craigslist", "Facebook", "Trustpilot", "BBB", "OfferUp"],
  };

  return routeTick(input, { skillsEnabled: useSkills && Boolean(process.env.DEEPSEEK_API_KEY) });
}

export function tickToLegacyPayload(tickOut) {
  const themes =
    tickOut.analytics_snapshot?.metrics?.themes?.top_phrases?.map((t) => ({
      phrase: t.phrase,
      count: t.count ?? 1,
      sources: t.sources ?? [],
    })) ??
    (tickOut._themes || []).map((t) => ({
      phrase: t.phrase,
      count: t.count ?? t.mention_count ?? 1,
      sources: t.sources ?? [],
    }));

  return {
    alerts: tickOut.alerts ?? [],
    micro_themes: themes,
    prediction_cards: tickOut.prediction_cards ?? [],
    growth_actions: tickOut.growth_actions ?? [],
    analytics_snapshot: tickOut.analytics_snapshot ?? null,
    agent_log: tickOut.agent_log ?? [],
    refused: tickOut.refused ?? false,
    reason: tickOut.reason,
  };
}

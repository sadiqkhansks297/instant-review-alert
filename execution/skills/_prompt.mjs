export function buildContext(input) {
  const { business, memory, reviews_batch } = input;
  return {
    business_line: `${business.name} · ZIP ${business.zip}${business.industry ? ` · ${business.industry}` : ""}`,
    review_count: reviews_batch.length,
    review_ids: reviews_batch.map((r) => r.id),
    reviews_json: JSON.stringify(
      reviews_batch.slice(0, 25).map((r) => ({
        id: r.id,
        source: r.source,
        stars: r.stars,
        text: (r.text ?? "").slice(0, 200),
      })),
    ),
    memory_themes: JSON.stringify(memory?.top_themes?.slice(0, 15) ?? []),
    memory_baseline: JSON.stringify(memory?.baseline ?? {}),
  };
}

export function systemPreamble(ctx, skillGoal) {
  return `You are SalesSig review analytics. ${skillGoal}
Business: ${ctx.business_line}
Rules: Output JSON only. Cite review_id from the input batch for every factual claim. Use short-tail phrases (2-4 words) for themes. Never invent reviews. If evidence is thin, set evidence to "low".`;
}

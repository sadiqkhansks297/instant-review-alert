/**
 * Backtest resolver — open predictions past horizon → confirmed | falsified | expired.
 */

function avgStars(reviews) {
  if (!reviews.length) return null;
  return reviews.reduce((a, r) => a + r.stars, 0) / reviews.length;
}

function evaluateCard(prediction, reviews) {
  const madeAt = new Date(prediction.made_at).getTime();
  const windowReviews = reviews.filter((r) => new Date(r.scraped_at).getTime() >= madeAt);
  const baseline = prediction.value?.current_avg ?? prediction.value?.predicted_avg;

  if (prediction.kind === "rating_dip") {
    const current = avgStars(windowReviews);
    if (current == null) return false;
    if (prediction.value?.signal === "negative_streak_newest") {
      const streak = prediction.value.streak_negative_newest ?? 0;
      const recentNeg = windowReviews.filter((r) => r.stars <= 2).length;
      return recentNeg >= Math.max(1, streak);
    }
    const target = prediction.value?.predicted_avg ?? baseline;
    return current <= (target ?? 3.5) - 0.2;
  }

  if (prediction.kind === "anomaly" && prediction.value?.signal === "crisis_pressure_24h") {
    const last24h = windowReviews.filter(
      (r) => Date.now() - new Date(r.scraped_at).getTime() < 86400000,
    );
    if (last24h.length < 2) return false;
    const pct = Math.round((last24h.filter((r) => r.stars <= 2).length / last24h.length) * 100);
    return pct >= (prediction.value?.crisis_pressure_24h_pct ?? 50) - 10;
  }

  if (prediction.kind === "topic_surge") {
    const negRate = windowReviews.filter((r) => r.stars <= 2).length / Math.max(1, windowReviews.length);
    return negRate >= (prediction.value?.neg_rate ?? 0.35);
  }

  if (prediction.kind === "volume_spike") {
    const days = (Date.now() - madeAt) / 86400000;
    const rate = windowReviews.length / Math.max(1, days);
    return rate >= (prediction.value?.volume_per_day ?? 2);
  }

  return false;
}

export async function resolvePredictions(sb, businessId) {
  const now = Date.now();
  const { data: open, error } = await sb
    .from("predictions")
    .select("*")
    .eq("business_id", businessId)
    .eq("status", "open");

  if (error?.message?.includes("does not exist")) return { resolved: 0, skipped: true };
  if (!open?.length) return { resolved: 0 };

  const { data: reviews } = await sb
    .from("reviews")
    .select("stars, scraped_at")
    .eq("business_id", businessId)
    .order("scraped_at", { ascending: false })
    .limit(300);

  let resolved = 0;
  for (const p of open) {
    const horizonEnd = new Date(p.made_at).getTime() + (p.horizon_days ?? 7) * 86400000;
    const ageDays = (now - new Date(p.made_at).getTime()) / 86400000;

    if (ageDays > 30) {
      await sb
        .from("predictions")
        .update({ status: "expired", outcome_recorded_at: new Date().toISOString() })
        .eq("id", p.id);
      resolved++;
      continue;
    }

    if (now < horizonEnd) continue;

    const confirmed = evaluateCard(p, reviews ?? []);
    await sb
      .from("predictions")
      .update({
        status: confirmed ? "confirmed" : "falsified",
        outcome_recorded_at: new Date().toISOString(),
      })
      .eq("id", p.id);
    resolved++;
  }

  return { resolved };
}

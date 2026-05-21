/**
 * Condition → action evaluator. Default starter rules + user rules from DB.
 */

export const DEFAULT_RULES = [
  {
    id: "rule-bad-review-alert",
    name: "1-2 star instant alert",
    condition: { type: "new_review_stars_lte", value: 2 },
    action: { type: "alert", severity: "high" },
  },
  {
    id: "rule-topic-surge",
    name: "Negative theme velocity surge",
    condition: { type: "theme_velocity_gt", value: 0.3, polarity_lt: 0 },
    action: { type: "prediction_hint", kind: "topic_surge" },
  },
  {
    id: "rule-rating-dip-forecast",
    name: "Rating dip forecast",
    condition: { type: "forecast_rating_slope_lt", value: -0.05 },
    action: { type: "prediction_hint", kind: "rating_dip" },
  },
  {
    id: "rule-crisis-pressure-24h",
    name: "24h crisis pressure spike",
    condition: { type: "crisis_pressure_24h_gte", value: 50 },
    action: { type: "prediction_hint", kind: "anomaly" },
  },
  {
    id: "rule-negative-streak",
    name: "Consecutive negative streak",
    condition: { type: "negative_streak_gte", value: 2 },
    action: { type: "prediction_hint", kind: "rating_dip" },
  },
  {
    id: "rule-dispute-prep",
    name: "Dispute queue for 1-star",
    condition: { type: "new_review_stars_eq", value: 1 },
    action: { type: "dispute_prep" },
  },
];

export function evaluateRules(ctx) {
  const { newReviews = [], themes = [], forecasts = {}, customRules = [] } = ctx;
  const rules = [...DEFAULT_RULES, ...customRules];
  const actions = [];
  const alerts = [];

  for (const rule of rules) {
    const c = rule.condition;
    let hit = false;

    if (c.type === "new_review_stars_lte") {
      hit = newReviews.some((r) => r.stars <= c.value);
    } else if (c.type === "new_review_stars_eq") {
      hit = newReviews.some((r) => r.stars === c.value);
    } else if (c.type === "theme_velocity_gt") {
      hit = themes.some((t) => (t.velocity_w_w ?? 0) > c.value && (t.polarity ?? 0) < (c.polarity_lt ?? 0));
    } else if (c.type === "forecast_rating_slope_lt") {
      hit = forecasts.rating_dip?.value?.slope_per_tick < c.value;
    } else if (c.type === "crisis_pressure_24h_gte") {
      hit = forecasts.crisis_pressure?.trigger && (forecasts.crisis_pressure?.value?.crisis_pressure_24h_pct ?? 0) >= c.value;
    } else if (c.type === "negative_streak_gte") {
      hit = forecasts.negative_streak?.trigger && (forecasts.negative_streak?.value?.streak_negative_newest ?? 0) >= c.value;
    }

    if (!hit) continue;

    if (rule.action.type === "alert") {
      for (const r of newReviews.filter((x) => x.stars <= 2)) {
        alerts.push({
          severity: rule.action.severity || "high",
          message: `Bad ${r.stars}★ on ${r.source}: respond before more eyeballs.`,
          review_id: r.id,
          source: r.source,
          stars: r.stars,
          excerpt: r.text?.slice(0, 120),
        });
      }
    }

    actions.push({
      rule_id: rule.id,
      kind: rule.action.type,
      payload: rule.action,
    });
  }

  return { alerts, rule_actions: actions };
}

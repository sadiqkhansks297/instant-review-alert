# SOP 22 — Metrics Catalog (100+ deterministic)

> All metrics are pure JS, re-derivable from the `reviews` table alone. No LLM in this layer.
> Implementation: `execution/agent/aggregator.mjs`. Verify with `npm run agent:tick` and inspect `analytics_snapshot.metric_count`.

Current count: **125** leaves across 8 groups.

## Groups

| Group | Count | Purpose |
|-------|------:|---------|
| `volume` | 19 | Rate, recency, cadence, source spread |
| `sentiment` | 23 | Star distribution, polarity, volatility, word density |
| `themes` | 12 | Aggregates over short-tail phrases from `extract_themes` |
| `operational` | 15 | When/where reviews land; coverage |
| `competitive` | 8 | Competitor / price / staff mentions |
| `predictive` | 13 | Crisis signals fed into prediction cards |
| `reviewer` | 12 | Diversity, repeat, anonymity |
| `response` | 10 | Owner action queues |

## Highlights for the North Star (7-day crisis prediction)

These feed `forecast.mjs` and `buildPredictionCards`:

- `predictive.decline_velocity_7d_vs_30d` — sign + magnitude of the trend
- `predictive.streak_negative_newest` — momentum from the most recent reviews
- `predictive.crisis_pressure_24h_pct` / `crisis_pressure_7d_pct` — short-window negative rate
- `predictive.momentum_index` — 7d minus 30d average
- `predictive.baseline_drift` — current avg vs stored baseline
- `sentiment.sentiment_volatility_7d` — variance proxy for "things are unstable"
- `themes.emerging_count` — count of theme rows with `velocity_w_w > 0.2`

## Re-derivability invariant

If `analytics_snapshots` is wiped, rerunning `aggregateMetrics(reviews, themes, memory)` reproduces the same numbers up to floating-point. Themes are also re-derivable: `extract_themes` skill or `deterministicThemes` fallback in `router.mjs`.

## When to add a metric

1. Add a leaf to the appropriate group in `aggregator.mjs`.
2. Run `npm run agent:tick` — confirm `metric_count` increased.
3. Update the count at the top of this file.
4. If the metric drives a prediction card, wire it through `forecast.mjs` and document in `architecture/50-predictive.md`.

## What NOT to put here

- Anything that requires an LLM call (use a skill in `execution/skills/`).
- Anything that depends on data outside the `reviews` table for that business.
- Cross-business comparisons (constitution: scope to the registered business only).

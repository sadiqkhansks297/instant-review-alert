# SOP 50 — Hybrid Predictive Layer

## Numbers (deterministic)

`execution/agent/forecast.mjs`

- Rolling linear regression on star series → `predicted_avg`, `slope_per_tick`
- EMA on last 14 reviews
- Confidence from variance
- Theme velocity via `forecastThemeVelocity`
- **24h crisis pressure** (`forecastCrisisPressure`) — `crisis_pressure_24h_pct ≥ 50` with ≥2 reviews in 24h → `anomaly` card
- **Negative streak** (`forecastNegativeStreak`) — `streak_negative_newest ≥ 2` → `rating_dip` card (deduped vs slope-only dip)

Metrics from `aggregator.mjs` → `metrics.predictive` are passed into `buildNumericForecasts` so forecast triggers stay aligned with the 125-metric snapshot.

## Narrative (DeepSeek)

`predict_trend` skill receives numeric forecast JSON only — cannot change the numbers.

## Prediction cards

Built in `router.mjs` → `buildPredictionCards`:

- `horizon_days` ≥ 7 (North Star)
- `status: open` until horizon elapses
- Backtest resolver (Phase T): compare actual vs predicted → `confirmed` | `falsified`

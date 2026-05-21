# SOP 40 — Rules Engine

## Tool

`execution/agent/rules.mjs`

## Default rules

1. `rule-bad-review-alert` — new review ≤ 2★ → high severity alert
2. `rule-topic-surge` — negative theme velocity > 0.3 → topic_surge hint
3. `rule-rating-dip-forecast` — forecast slope < -0.05 → rating_dip hint
4. `rule-dispute-prep` — new 1★ → dispute_prep action

## Custom rules

Stored in `automation_rules` table (`condition` jsonb, `action` jsonb, `enabled`).

## Condition types (extensible)

- `new_review_stars_lte`, `new_review_stars_eq`
- `theme_velocity_gt`
- `forecast_rating_slope_lt`

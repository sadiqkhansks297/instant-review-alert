# SOP 10 — Skill Contract (DeepSeek)

## Universal contract

Every skill in `execution/skills/index.mjs` MUST:

1. Build system prompt from `execution/skills/_prompt.mjs` (business + memory injection)
2. Call `execution/lib/deepseek.mjs` with `response_format: json_object`
3. Pass output through `execution/agent/citation-guard.mjs`
4. Log `{ skill, tokens_in, tokens_out, cited_ids, dropped_uncited }` to `agent_log`

## Skill registry

| Skill | SOP | Output keys |
|---|---|---|
| `extract_themes` | `11-skill-extract_themes.md` | `themes[]` |
| `detect_emotion` | `11-skill-detect_emotion.md` | `emotions[]` |
| `score_authenticity` | `11-skill-score_authenticity.md` | `scores[]` |
| `match_taxonomy` | `11-skill-match_taxonomy.md` | `matches[]` |
| `detect_anomaly` | `11-skill-detect_anomaly.md` | `anomalies[]` |
| `predict_trend` | `11-skill-predict_trend.md` | `narrative, drivers, confidence` |
| `compare_to_history` | `11-skill-compare_to_history.md` | `deltas[]` |
| `forecast_volume` | `11-skill-forecast_volume.md` | `narrative, drivers, confidence` |
| `score_risk` | `11-skill-score_risk.md` | `risk_score, factors[]` |
| `extract_entities` | `11-skill-extract_entities.md` | `entities[]` |
| `suggest_reply` | `11-skill-suggest_reply.md` | `replies[]` |
| `growth_actions` | `11-skill-growth_actions.md` | `actions[]` (short-phrase owner actions) |

## When to update

Logic change → update the `11-skill-*.md` SOP first → then `execution/skills/index.mjs`.

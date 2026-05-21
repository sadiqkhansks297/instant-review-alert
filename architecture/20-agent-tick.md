# SOP 20 — Agent Tick (one run)

## Input

`AgentTickInput` per `CLAUDE.md`.

## Order (router.mjs)

1. `checkRefusal` — < 10 reviews → stop
2. `extract_themes` (DeepSeek) or deterministic fallback
3. `detect_anomaly` (DeepSeek)
4. `aggregateMetrics` (pure JS)
5. `buildNumericForecasts` (pure JS regression)
6. `predict_trend` narrative if rating dip triggered
7. `score_risk` narrative
8. `buildPredictionCards` — horizon ≥ 7d, confidence filter ≥ 0.4 for feed
9. `evaluateRules` — alerts + rule_actions

## Output

`AgentTickOutput` written to Supabase + `.tmp/tick-output.json` in dev.

## Verify

```bash
node execution/agent/tick.mjs              # deterministic, no LLM cost
node execution/agent/tick.mjs --skills     # full DeepSeek pipeline
```

# SOP 00 — Agent Lifecycle Overview

## Purpose

Autonomous review analytics agent for local businesses. North Star: predict reputation crises ≥ 7 days ahead with measurable backtest accuracy.

## Lifecycle

```
Register business (name + ZIP)
    → backfill (12mo scrape via scrape.do, persist to `reviews`)
    → pg_cron fires agent-tick every 60s per active business
        → scrape new reviews
        → run skills (DeepSeek, citation-guarded)
        → aggregate 100+ metrics
        → hybrid forecast (deterministic numbers + DeepSeek narrative)
        → emit prediction_cards (feed payload)
        → evaluate rules → alerts + rule_actions
        → persist snapshots + predictions
    → SSE pushes prediction_cards to `/app`
    → at horizon: resolve prediction open → confirmed | falsified
```

## Layers (A.N.T.)

| Layer | Path | Role |
|---|---|---|
| Architecture | `/architecture/*.md` | SOPs — update before code changes |
| Navigation | `execution/agent/router.mjs` | Orchestration only |
| Tools | `execution/agent/*.mjs`, `execution/skills/*.mjs` | Deterministic + skill runners |

## Weight enforcement

- 10% alerts: `rules.mjs` + real-time new-review detection
- 10% automations: `automation_rules` table + `evaluateRules`
- 80% analytics: `aggregator.mjs` + 11 DeepSeek skills

## Refusal

Tick returns `{ refused: true, reason }` when batch < 10 reviews or business unknown. No predictions emitted.

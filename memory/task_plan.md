# task_plan.md — Autonomous Review Analytics Agent

## North Star (locked 2026-05-21)

> **Predict a reputation crisis — a rating dip or a topic surge — at least 7 days before it materializes, with measurable accuracy on backtests.**

This is the singular outcome that means we've won. Every architectural choice from here forward is judged by: does it move us closer to (a) detecting a crisis precursor earlier, or (b) raising the measurable accuracy of those predictions on historical data?

### Implications

- **80% data-mining weight** is correct: pattern memory is what makes 7-day lead time possible
- The agent's primary output is not "alerts when bad reviews land" — it is "predictions of bad reviews that haven't landed yet"
- Backtesting is a first-class deliverable, not an afterthought (we need a measurable accuracy number)
- `predict_trend`, `detect_anomaly`, `forecast_volume`, `score_risk`, and `compare_to_history` skills become load-bearing
- The UI's hero metric is **predicted crisis risk + days-of-lead-time**, not current rating

## Weight Allocation (locked)

- 10% real-time alert detection
- 10% AI rule-based automations
- 80% data-mining + insights from reviews

## Skill Registry (DeepSeek)

Each skill: input batch → memory-injected system prompt → strict JSON schema → citation-validated output → persisted.

| # | Skill | Purpose |
|---|---|---|
| 1 | `extract_themes` | Mine short-tail phrases ("long line", "very mean") with polarity + sources |
| 2 | `detect_emotion` | Per-review emotion vectors (anger, frustration, delight, surprise) |
| 3 | `score_authenticity` | Fake / suspicious review detection (0-1 score + reasons) |
| 4 | `match_taxonomy` | Categorize into service / product / staff / price / wait / cleanliness / quality |
| 5 | `predict_trend` | Generate "why" narrative for a numeric forecast |
| 6 | `compare_to_history` | Diff current analytics batch against baseline memory |
| 7 | `detect_anomaly` | Flag unusual patterns (review surge, theme spike, polarity flip) |
| 8 | `forecast_volume` | Narrative for forecasted review volume |
| 9 | `score_risk` | 0-100 risk score with cited factors |
| 10 | `extract_entities` | Staff / menu / competitor name extraction |
| 11 | `suggest_reply` | Owner reply draft per review |

**Skill contract** — every skill enforces all of:
1. System-prompt scaffold (business context + memory injection)
2. JSON-schema-validated output (response_format: json_object)
3. Citation guard (review_id refs must exist in input batch)
4. Post-validate strip (drop fields/claims that violate the contract)
5. Token + cost logging

## Phases

### Phase B — Blueprint (Vision & Logic)

- [x] B.1 — North Star answered (predict reputation crises ≥ 7 days ahead, measurable on backtests)
- [x] B.2 — Integrations confirmed (scrape.do · DeepSeek · Supabase Postgres + Auth + Edge Functions + **pgvector**; no email/SMS/Slack/Stripe for now)
- [x] B.3 — Source of Truth defined (Supabase Postgres strict; `reviews` table is the irreducible canon; everything else is re-derivable)
- [x] B.4 — Delivery Payload defined: predictions feed inside `/app` (newest-first stream of prediction cards, each with open/confirmed/falsified/expired state; the feed IS the backtest log)
- [x] B.5 — Behavioral Rules defined (protocol defaults — ops-briefing tone, 7 MUST, 5 MUST NOT, 6 refusal triggers)
- [x] B.6 — JSON Data Schema (Input → Output) locked in CLAUDE.md
- [x] Research log captured in `findings.md`
- [x] **Blueprint approval** — user signed off 2026-05-21

### Phase L — Link (Connectivity)

- [x] L.1 — scrape.do probe (`execution/probes/scrape-do.mjs`) — green
- [x] L.2 — DeepSeek probe (`execution/probes/deepseek.mjs`) — green
- [x] L.3 — Supabase probe (`execution/probes/supabase.mjs`) — green (profiles, businesses, reviews, review_alerts, micro_themes)
- [x] L.4 — Supabase Auth probe — green
- [ ] L.5 — pgvector + agent tables — run `execution/probes/sql/enable-extensions.sql` in Supabase SQL editor (non-blocking warning)
- [x] L.6 — `npm run link-test` → `all_blocking_green: true`

### Phase A — Architect (A.N.T. 3-layer)

**A (Architecture / SOPs)**:
- [x] `architecture/00-overview.md` — agent lifecycle
- [x] `architecture/10-skills.md` — skill contract spec
- [x] `architecture/11-skill-<name>.md` × 11 — one SOP per skill
- [x] `architecture/20-agent-tick.md` — what one tick does, in order
- [x] `architecture/30-backfill.md` — 12-month historical mine
- [x] `architecture/40-rules-engine.md` — condition → action evaluator
- [x] `architecture/50-predictive.md` — hybrid regression + narrative
- [x] `architecture/60-realtime-channel.md` — SSE contract

**N (Navigation)**:
- [x] `execution/agent/router.mjs` — routes data between skills + tools, no business logic of its own

**T (Tools / deterministic scripts)**:
- [x] `execution/skills/index.mjs` — 11 DeepSeek skills + citation guard
- [x] `execution/agent/tick.mjs` — orchestrates one tick (`npm run agent:tick`)
- [x] `execution/agent/backfill.mjs` — 12-month history miner (`npm run agent:backfill`)
- [x] `execution/agent/forecast.mjs` — pure rolling regression + EMA
- [x] `execution/agent/aggregator.mjs` — builds metric snapshot (32+ keys, expandable)
- [x] `execution/agent/rules.mjs` — rule evaluator
- [x] `execution/agent/citation-guard.mjs` — drops uncited LLM claims

### Phase S — Stylize (minimal wiring — COMPLETE)

- [x] S.1 — Predictions strip + existing 3-column dashboard (no full rebuild)
- [x] S.2 — SSE live channel + `useAgentStream` hook
- [x] S.3 — `npm run verify:ui` documented in CLAUDE.md
- [ ] S.4 — Screenshot or live URL ready for sign-off

### Phase T — Trigger (code complete — deploy to Supabase)

- [x] T.1 — Edge Functions `agent-tick` + `agent-backfill` in `supabase/functions/`
- [x] T.2 — `pg_cron` SQL template in `execution/probes/sql/phase-t-cron.sql`
- [x] T.3 — Budget env vars (`SCRAPE_MAX_SOURCES`, `AGENT_SKILLS`, cron LIMIT)
- [x] T.4 — `architecture/99-self-heal.md`
- [x] T.5 — Maintenance log in CLAUDE.md

## Checklist (live)

- [x] Protocol 0 — memory + CLAUDE.md scaffolded
- [ ] Phase B in progress — Blueprint discovery

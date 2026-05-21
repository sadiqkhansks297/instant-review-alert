# progress.md — what was done, errors hit, tests run, results

> Append-only log. Newest at the top.

## 2026-05-21

### Phase S — Stylize complete (minimal wiring)
- **Server:** `server/lib/agent-run.js` → `routeTick()` on scan when ≥10 reviews
- **UI:** `PredictionCardsStrip` + SSE `useAgentStream` + Live badge
- **Verify:** `npm run verify:ui` / `verify:ui:live`

### Aggregator expansion (post-deploy)
- Expanded `execution/agent/aggregator.mjs` from 32 → **125** deterministic metrics
- Added groups: 19 volume · 23 sentiment · 12 themes · 15 operational · 8 competitive · 13 predictive · 12 reviewer · 10 response
- New predictive signals wired for North Star: `crisis_pressure_24h_pct`, `streak_negative_newest`, `momentum_index`, `baseline_drift`, `sentiment_volatility_7d`
- SOP: `architecture/22-metrics-catalog.md`

### Phase T — Trigger (ready to deploy)
- **Edge:** `supabase/functions/agent-tick`, `agent-backfill`
- **Core:** `execution/agent/tick-service.mjs`, `resolve-predictions.mjs`
- **Express:** `POST /api/internal/agent-tick` (CRON_SECRET)
- **SQL:** `execution/probes/sql/phase-t-cron.sql` (user replaces project ref + secret)
- **SOP:** `architecture/99-self-heal.md`
- **User action:** run SQL files, `supabase functions deploy`, set secrets

### Phase A — Architect complete
- **SOPs**: `architecture/00` through `60` + `11-skill-*.md` × 11
- **Tools**: `execution/agent/{router,tick,backfill,forecast,aggregator,rules,citation-guard}.mjs`
- **Skills**: `execution/skills/index.mjs` (11 DeepSeek skills via `run-skill.mjs`)
- **Verify**: `npm run agent:tick` → 1 prediction card, 2 alerts, 32 metrics, output `.tmp/tick-output.json`
- **Scripts**: `agent:tick`, `agent:tick:skills`, `agent:backfill`
- Next: Phase S (predictions feed UI + SSE) or Phase T (Edge Functions + pg_cron)

### Phase L — Link complete
- Ran `node execution/probes/run-all.mjs` → **`all_blocking_green: true`**
- scrape.do: HTTP 200 (1110 bytes sample)
- DeepSeek: HTTP 200, model `deepseek-v4-flash`, JSON mode OK
- Supabase REST: all core tables exist (profiles, businesses, reviews, review_alerts, micro_themes)
- Supabase Auth: `/auth/v1/health` OK with publishable key
- **Warnings (non-blocking):**
  - pgvector: `theme_embeddings` not yet created — user must run `execution/probes/sql/enable-extensions.sql`
  - pg_cron: enable in dashboard, schedule in Phase T
  - Edge Functions: deploy in Phase T
- Report: `.tmp/link-report.json`
- `npm run link-test` now points to `execution/probes/run-all.mjs`

### Phase B.5 + B.6 — Behavioral Rules + Data Schema locked
- Behavioral rules: protocol defaults (ops-briefing tone, citation/confidence/refusal rules) — user skipped picker, can override
- `AgentTickInput` schema locked in CLAUDE.md
- `AgentTickOutput` schema locked (prediction_cards feed + analytics_snapshot + alerts + rule_actions + agent_log)
- **Blueprint COMPLETE** — HALT on `/execution/` logic lifts after user approves Blueprint

### Phase B.4 — Delivery Payload locked
- **Predictions feed inside `/app`** — newest-first stream of prediction cards
- Card states: open → confirmed | falsified | expired (auto-resolved at horizon)
- The feed is intrinsically the backtest log → directly satisfies the "measurable accuracy on backtests" half of the North Star
- Canonical card shape committed to CLAUDE.md Output Schema
- 100+ analytics remain — they live in drilldown drawers reachable from any card, not as the headline payload

### Phase B.3 — Source of Truth locked
- **Supabase Postgres (strict)** is the single canonical store
- `reviews` table is the irreducible canon — every other table (analytics_snapshots, theme_timeseries, predictions, agent_memory) is deterministically re-derivable from it
- scrape.do raw output goes to `/.tmp/` per tick and is discarded after successful extraction
- LLM skill outputs persist ONLY after the citation guard passes; uncited claims drop at write-time, never poisoning the store
- Backtests can torch + rebuild snapshots without touching the canonical `reviews` table

### Phase B.2 — Integrations locked
- **Lean stack**: scrape.do + DeepSeek + Supabase only
- **Added**: Supabase pgvector for semantic theme memory (supports backtest accuracy on 7-day predictions)
- **Deferred**: email/SMS/Slack/Stripe — not required for North Star
- Phase L probes must cover: scrape.do, DeepSeek, Supabase Postgres, Supabase Auth, `pg_cron` extension, `pgvector` extension, Edge Functions reachability

### Phase B.1 — North Star locked
- Selected: **Predict a reputation crisis ≥ 7 days before it lands, with measurable backtest accuracy**
- Backtesting is now a first-class deliverable
- Predictive skills (`predict_trend`, `detect_anomaly`, `forecast_volume`, `score_risk`, `compare_to_history`) become load-bearing
- UI hero metric will be predicted crisis risk + days-of-lead-time, not current rating

### Protocol 0 — Initialization
- Wrote `CLAUDE.md` (Project Constitution + skill registry + phase status)
- Wrote `memory/task_plan.md`, `memory/findings.md`, `memory/progress.md`, `memory/decisions.md`
- Created folder scaffolding: `architecture/`, `execution/`, `execution/probes/`, `.tmp/`
- Added `.tmp/` to `.gitignore`
- **HALT** triggered per protocol: cannot write `/execution/` logic until Phase B.6 Data Schema is locked

### Prior context (carried over from earlier in this session)
- scrape.do integration replaced Firecrawl — handshake passing
- Frontend Supabase auth keys wired into `.env`
- `/app` auth guard temporarily disabled by user request for testing
- `profiles` table SQL drafted in `server/scripts/db-init.js`
- Auth UI shipped (`/signup`, `/login` with split layout + trial badge)
- Tool UI uses staggered reveal + aurora background

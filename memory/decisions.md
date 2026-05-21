# decisions.md — architectural choices and the reason behind each

> Append-only. Each row: WHEN · WHAT · WHY.

| Date | Decision | Reason |
|---|---|---|
| 2026-05-20 | scrape.do replaces Firecrawl | User-provided token; rendered SERP scraping for review sources; cheaper than Firecrawl for SERP-style fetches |
| 2026-05-20 | DeepSeek is the sole LLM | User-specified; cost-efficient JSON-mode output; sufficient for narrative + extraction tasks |
| 2026-05-20 | Supabase Postgres is single source of truth | Already in stack; RLS-friendly; `pg_cron` available for the autonomous loop |
| 2026-05-20 | Auth via Supabase + `profiles` table with `trial_started_at` + `plan='trial'` | 7-day free trial bookkeeping with RLS isolation; no separate billing system yet |
| 2026-05-21 | Agent loop deploys on Supabase Edge Functions, triggered by `pg_cron` | Production-grade, restart-resilient, scales per-business; existing Express server retained for SSE realtime + frontend-facing endpoints |
| 2026-05-21 | Historical backfill: last 12 months on first scan | Solid pattern baseline for prediction without burning scrape.do credits on ancient data; can be expanded later per-customer |
| 2026-05-21 | Predictions are hybrid: deterministic rolling regression + DeepSeek narrative | Numbers must never be hallucinated; LLM only writes the "why" text. Anti-hallucination by architecture, not by prompt |
| 2026-05-21 | Skill framework lives at `execution/skills/*.mjs` and `architecture/11-skill-*.md` | Atomic, testable, paired SOP+code, citation-guarded |
| 2026-05-21 | Adopt B.L.A.S.T. + A.N.T. protocol | User-requested operating model; coding is gated behind Phase B Data Schema lock |
| 2026-05-21 | North Star: predict crises ≥ 7 days ahead w/ backtest accuracy | User-selected during Phase B.1; reorients project around predictive skills and makes backtesting first-class |
| 2026-05-21 | Stack stays lean: scrape.do + DeepSeek + Supabase (Postgres + Auth + Edge Functions + pgvector). No email/SMS/Slack/Stripe | User-selected during Phase B.2; pgvector added specifically for semantic theme memory needed by 7-day prediction accuracy |
| 2026-05-21 | Source of Truth: Supabase Postgres (strict). `reviews` table is the irreducible canon | User-selected during Phase B.3. All 100+ analytics re-derivable from `reviews` alone; scrape.do output cached in `/.tmp/` then discarded; LLM outputs persisted ONLY post-citation-guard. Snapshots can be torched and rebuilt deterministically — prevents LLM poisoning of the store |
| 2026-05-21 | Delivery Payload: predictions feed inside `/app` (newest-first prediction cards w/ open/confirmed/falsified/expired states) | User-selected during Phase B.4. The feed IS the backtest log — every card auto-resolves at horizon, producing the measurable accuracy required by the North Star. Owners scroll predictions like a social feed; 100+ analytics live in supporting drawers reachable from cards |

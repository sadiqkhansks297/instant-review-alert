# findings.md — research, discoveries, constraints

> Living log of prior art, constraints discovered while building, and accelerators worth reusing.

## Prior art already integrated

| Source | What it gave us | Where it landed |
|---|---|---|
| `open-design-shallow/design-systems/linear-app` | Elevation ramp, near-black ink discipline | `src/styles/ss-theme.css` `--ss-elev-1/2/3` |
| `open-design-shallow/design-templates/.../aurora.css` | Radial gradient atmosphere | `.ss-aurora-bg` + `@keyframes ss-aurora` |
| `open-design-shallow/design-templates/.../editorial-serif.css` | Display tracking discipline | `--ss-tracking-display: -0.035em` |
| `open-design-shallow/design-templates/.../glassmorphism.css` | `backdrop-filter` glass surface | `.ss-card-glass` + `--ss-blur-glass` |
| Landing motion vocabulary (`ss-feed-in`, `ss-ping`, `ss-radar`, `ss-shimmer`, `ss-pop`) | Brand-consistent motion primitives | Reused + remixed in auth + tool surfaces |

Detailed harvest captured in `graphify-out/DESIGN_HARVEST.md`.

## External services

| Service | Status | Notes |
|---|---|---|
| scrape.do | KEY PRESENT in `server/.env` | Token: `4983778eb501475b9f84eef49243b00302e5ee3882d` · GET `https://api.scrape.do/?token=…&url=…` · supports `render=true` + `geoCode=us` |
| DeepSeek Chat | KEY PRESENT in `server/.env` | `sk-4a668b7d678b4a33a72ae71f93b3b570` · endpoint `https://api.deepseek.com/chat/completions` · supports `response_format: { type: "json_object" }` |
| Supabase (DB + Auth) | KEY PRESENT | URL `https://ldaaeyjyhwyxavwalhib.supabase.co` · anon (frontend) + service-role (backend) configured |
| Supabase Edge Functions / `pg_cron` | NOT YET VERIFIED | Phase L probe required to confirm `pg_cron` extension enabled and edge runtime reachable |
| Supabase **pgvector** | SQL READY, NOT RUN | Run `execution/probes/sql/enable-extensions.sql` — creates `vector` extension + `theme_embeddings` + agent tables |
| Supabase Edge Functions / `pg_cron` | Phase T | Enable `pg_cron` extension via same SQL file; schedule agent-tick in Phase T |

## Existing schema (Supabase)

Tables already designed (see `server/scripts/db-init.js`):
- `profiles` (id, email, full_name, trial_started_at, plan, created_at)
- `businesses` (id, user_id, name, zip, created_at, last_scanned_at)
- `reviews` (id, business_id, source, stars, review_text, reviewer_name, scraped_at)
- `review_alerts` (id, business_id, review_id, severity, message, source, stars, excerpt)
- `micro_themes` (id, business_id, phrase, mention_count, sources jsonb)

**Tables still required for the agent (Phase A)**:
- `agent_runs` (id, business_id, started_at, ended_at, reviews_scanned, status)
- `analytics_snapshots` (id, business_id, taken_at, metrics jsonb)
- `theme_timeseries` (id, business_id, phrase, ts, count, polarity, velocity)
- `predictions` (id, business_id, kind, horizon_days, value, confidence, narrative, made_at)
- `automation_rules` (id, business_id, name, condition jsonb, action jsonb, enabled)
- `agent_memory` (id, business_id, kind, key, value jsonb, updated_at)
- `review_entities` (id, review_id, kind, value, sentiment)

## Constraints

- **Email rate limit** on Supabase Auth — confirmation emails can throttle during dev (see signup `try-signin-on-rate-limit` fallback)
- **scrape.do credits** are finite — backfill budget must be capped (currently planned: ≤ 50 SERPs per business on first scan)
- **DeepSeek tokens** must be tracked per business per hour to avoid runaway cost
- **Edge Function CPU/wall time** limits (~30s per invocation) — long backfills must chunk into multiple invocations or run via the Express server

## Accelerators

- `framer-motion` already installed
- `lucide-react` icons in place
- TanStack Router file-based routes + `beforeLoad` guard available for auth gating
- `useAuth()` hook already wired (Supabase session + profile fetch)

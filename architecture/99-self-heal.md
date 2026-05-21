# SOP 99 — Self-Annealing & Operations

## Loop

1. **Detect** — `agent_runs.status = refused|error`, probe failures, falsified prediction rate spike
2. **Diagnose** — read `agent_runs.error`, `.tmp/link-report.json`, `.tmp/verify-ui-report.json`
3. **Fix** — patch `execution/` or `supabase/functions/`, update matching `architecture/*.md`
4. **Verify** — `npm run verify:ui` then `npm run link-test`
5. **Log** — append row to `CLAUDE.md` Maintenance Log

## Budget guards (Phase T)

| Guard | Env | Default |
|-------|-----|---------|
| Scrape sources per tick | `SCRAPE_MAX_SOURCES` | 5 |
| DeepSeek skills on cron | `AGENT_SKILLS` | `false` (deterministic only) |
| Active businesses per minute | SQL `LIMIT 20` in `phase-t-cron.sql` | 20 |
| Trial gate | `profiles.plan` | refuse tick when inactive |

## Failure modes

| Symptom | Likely cause | Action |
|---------|--------------|--------|
| `insufficient_reviews` | Scrape returned &lt; 10 | Run `agent:backfill`, widen sources |
| `scrape_total_failure` | scrape.do key / quota | Check `SCRAPE_DO_API_KEY`, probe scrape-do |
| `predictions` insert fails | SQL not run | Run `enable-extensions.sql` |
| Edge import error | Deno cannot load `execution/*.mjs` | Set `AGENT_TICK_HTTP_URL` to Express internal route |
| SSE silent | API not running | `npm run dev:api`; check Vite proxy |

## Express fallback (dev / rescue)

When Edge Functions cannot import Node execution modules:

```env
# server/.env + supabase secrets
AGENT_TICK_HTTP_URL=http://host.docker.internal:3001
CRON_SECRET=your-random-secret
```

pg_cron → Edge `agent-tick` → HTTP → `POST /api/internal/agent-tick`

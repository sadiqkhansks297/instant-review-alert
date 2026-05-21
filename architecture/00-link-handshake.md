# SOP 00 — Phase L Link Handshake

## Goal

Confirm every external dependency responds before writing agent logic in `/execution/`.

## Probes

| Probe | Script | Pass criteria |
|---|---|---|
| scrape.do | `execution/probes/scrape-do.mjs` | HTTP 200 on `api.scrape.do` |
| DeepSeek | `execution/probes/deepseek.mjs` | `chat/completions` returns choices |
| Supabase REST | `execution/probes/supabase.mjs` | REST reachable; core tables respond |
| Supabase Auth | `execution/probes/supabase-auth.mjs` | `/auth/v1/health` OK with anon key |
| Extensions | `execution/probes/supabase-extensions.mjs` | Informational; SQL in `sql/enable-extensions.sql` |

## Run

```bash
node execution/probes/run-all.mjs
```

Report written to `.tmp/link-report.json`.

## On failure

1. Read `.tmp/link-report.json`
2. Fix credentials in `server/.env` or `.env`
3. Run missing SQL from `server/scripts/db-init.js` + `execution/probes/sql/enable-extensions.sql`
4. Re-run until `all_blocking_green: true`
5. Log result in `memory/progress.md`

## Self-anneal

If a probe fails for a new reason, append the fix here before patching the probe script.

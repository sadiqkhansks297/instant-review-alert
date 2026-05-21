# SOP 30 — 12-Month Backfill

## Goal

Seed `reviews` table with enough history for baseline + backtests.

## Tool

`execution/agent/backfill.mjs` → `execution/lib/scrape.mjs`

## Limits

- Max 8 sources per run (credit budget)
- Raw HTML in `/.tmp/` only, discarded after extraction
- Dedupe by `(business_id, source, text hash)` on persist (Phase T)

## Real scrape orchestration (post-2026-05-21)

- `execution/lib/scrape.mjs` calls per-platform extractors in `execution/lib/scrapers/*.mjs` in parallel
- Each extractor: SERP discovery → review page (with `render` and `super` fallback) → paginate → return `{id, source, stars, text, reviewer_name, scraped_at}` with stable hash IDs
- Default target 100 reviews per scan, cap 300
- Reality check (2026-05-21): **Trustpilot** (100+), **Tripadvisor** (5–20/page with `render`), **Google** (SERP snippets, ~4–10) work on standard scrape.do. **Yelp** and **BBB** need `render` + `super` and often return 0 until scrape.do plan supports `playWithBrowser` or longer JS wait. Orchestrator uses `fetchHtmlResilient` (auto-escalates to `super` on block screens).
- Source-by-source counts return in `rows._meta` so the UI/agent can see what worked.

## Verify

```bash
node execution/agent/backfill.mjs "Mike's Plumbing" 11201
```

Output: `.tmp/backfill-output.json`

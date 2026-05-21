# CLAUDE.md — Project Constitution

> SalesSig Instant Review Alert · Autonomous AI analytics agent that safeguards public reviews for local brick-and-mortar businesses.

## Mission

Build a fully autonomous agent that captures, mines, and predicts patterns in public reviews for local businesses without human intervention. The agent produces 100+ live analytics per business and triggers protective automations when risk is detected.

## North Star (locked 2026-05-21)

> Predict a reputation crisis — rating dip or topic surge — at least **7 days before** it materializes, with measurable accuracy on backtests.

Every change is measured against this outcome.

## Delivery Payload (locked 2026-05-21)

**A predictions feed inside `/app`** — newest-first stream of *prediction cards*. Each card is one prediction the agent generated autonomously. The owner scrolls predictions the way they'd scroll a social feed; there is no "today's report" moment, only an ever-growing audit trail of what the agent saw and forecast.

### Anatomy of one prediction card (the canonical payload unit)

```jsonc
{
  "id": "uuid",
  "made_at": "ISO8601",
  "kind": "rating_dip | topic_surge | volume_spike | competitor_mention | anomaly",
  "horizon_days": 7,                      // ≥ 7 for North Star alignment
  "value": { /* kind-specific numeric forecast */ },
  "confidence": 0.0_to_1.0,
  "lead_time_days": 7,                    // gap between made_at and predicted event date
  "drivers": [
    { "phrase": "long line", "polarity": -0.6, "velocity": 0.35, "evidence_ids": ["review_xxx"] }
  ],
  "narrative": "Short DeepSeek-generated 'why' \u2014 max 240 chars, every claim citing a driver.",
  "evidence_ids": ["review_xxx", "review_yyy"],   // every claim cited
  "status": "open | confirmed | falsified | expired",
  "outcome_recorded_at": "ISO8601|null"   // populated by backtest when horizon ends
}
```

### Card states (drive the UI)
- **open** — horizon not yet reached; "watching"
- **confirmed** — predicted event happened within horizon → counts toward North Star accuracy
- **falsified** — horizon reached, event did not happen → counts toward accuracy
- **expired** — soft-aged (>30d) without confirmation/falsification path

### Why a feed beats a daily brief / single radar card

- A feed is intrinsically a **backtest log** — every card is timestamped and gets a confirmed/falsified outcome, which is the literal definition of "measurable accuracy on backtests"
- Owners stay engaged because the agent keeps producing
- It compounds: the feed itself becomes the training surface for prediction quality over time

### Implication for skills + tools

- `predict_trend`, `forecast_volume`, `detect_anomaly`, `score_risk`, `compare_to_history` each emit prediction cards (different `kind`)
- `extract_themes` + `detect_emotion` + `extract_entities` produce the drivers used in the cards
- `suggest_reply` is one click away from each card so the owner can act
- All 100+ analytics still exist — they live in supporting tabs/drawers reachable from a card, not as the headline payload

## Weight Allocation (immutable)

| Weight | Surface |
|--------|---------|
| 10% | Real-time alert detection (per-second capture, ≤ 60s end-to-end) |
| 10% | AI rule-based automations (default + user-defined) |
| 80% | Data-mining + agentic analytics (the 100+ insights) |

## Tech Stack

| Layer | Tech | Lives In |
|---|---|---|
| Frontend | TanStack Start, React 19, Vite, Tailwind, `--ss-*` theme | `src/` |
| Auth | Supabase Auth + `profiles` table (7-day trial) | `src/lib/`, `src/hooks/` |
| API server (dev + SSE) | Node.js Express | `server/` |
| Autonomous loop | Supabase Edge Functions + `pg_cron` | `supabase/functions/` (TBD) |
| LLM | DeepSeek Chat | Via skills registry |
| Scraping | scrape.do | Via skills registry |
| Database | Supabase Postgres | Supabase |
| Semantic memory | Supabase **pgvector** (theme similarity for backtesting) | Supabase |
| Memory | `agent_memory` + `analytics_snapshots` + `theme_timeseries` | Supabase |

## Pre-Committed Architectural Decisions

1. **Autonomous loop** runs as Supabase Edge Function via `pg_cron` per active business (production-ready, restart-resilient)
2. **Historical backfill**: 12 months on first scan (pattern baseline)
3. **Predictions**: hybrid — deterministic rolling regression for numbers + DeepSeek narrative for "why"
4. **scrape.do** for review SERP harvesting (replaced Firecrawl)
5. **DeepSeek** is the sole LLM (cost + structured JSON)
6. **Existing Express server** stays for SSE realtime channel + frontend-facing endpoints; does not run the scraping loop

## Skill Registry (DeepSeek-powered)

Every DeepSeek call routes through one of these skills. Each skill enforces: system-prompt scaffold · JSON-schema-validated output · memory injection · citation guard · post-validate strip.

| # | Skill | Purpose | Output (top-level keys) |
|---|---|---|---|
| 1 | `extract_themes` | Short-tail phrase mining ("long line", "very mean") | `themes[{phrase, count, sources[], polarity, review_ids[]}]` |
| 2 | `detect_emotion` | Per-review emotion breakdown | `emotions[{review_id, anger, frustration, delight, surprise, neutral}]` |
| 3 | `score_authenticity` | Fake/suspicious review detection | `scores[{review_id, authenticity_score, reasons[]}]` |
| 4 | `match_taxonomy` | Bucket reviews: service/product/staff/price/wait/cleanliness/quality | `matches[{review_id, categories[]}]` |
| 5 | `predict_trend` | Narrative for a forecast | `narrative, drivers[], confidence` |
| 6 | `compare_to_history` | Diff current batch vs baseline memory | `deltas[{metric, delta, direction, evidence_ids[]}]` |
| 7 | `detect_anomaly` | Flag unusual patterns | `anomalies[{kind, severity, evidence_ids[], reason}]` |
| 8 | `forecast_volume` | Narrative for volume forecast | `narrative, drivers[], confidence` |
| 9 | `score_risk` | 0-100 risk score with reasoning | `risk_score, factors[], evidence_ids[]` |
| 10 | `extract_entities` | Staff / menu / competitor names | `entities[{kind, value, sentiment, review_ids[]}]` |
| 11 | `suggest_reply` | Owner reply draft per review | `replies[{review_id, tone, draft}]` |

### Anti-hallucination contract

Every skill MUST:
1. Receive business context (name, ZIP, industry, sources) + memory (last N analytics + top-K themes) in system prompt
2. Output strict JSON only — `response_format: json_object`
3. Cite `review_id`s from the input batch for every factual claim
4. Be filtered server-side: claims without valid citations are **dropped, not kept**
5. Mark insufficient evidence as `evidence: "low"` instead of guessing

## Data Schema (Input → Output) — LOCKED 2026-05-21

Coding in `/execution/` is permitted after Blueprint approval.

### Input shape — `AgentTickInput`

```jsonc
{
  "tick_id": "uuid",
  "tick_at": "ISO8601",
  "mode": "tick | backfill | backtest",
  "business": {
    "id": "uuid",
    "user_id": "uuid|null",
    "name": "string",
    "zip": "string",
    "industry": "string|null",
    "created_at": "ISO8601"
  },
  "reviews_batch": [
    {
      "id": "uuid",
      "source": "Google|Yelp|Nextdoor|Craigslist|Facebook|Trustpilot|BBB|OfferUp",
      "stars": 1,
      "text": "string",
      "reviewer_name": "string|null",
      "scraped_at": "ISO8601",
      "is_new": true
    }
  ],
  "memory": {
    "last_snapshot": { "taken_at": "ISO8601", "metrics": {} },
    "top_themes": [{ "phrase": "string", "count": 0, "polarity": -1_to_1, "velocity_w_w": 0 }],
    "baseline": {
      "avg_stars_30d": 0,
      "avg_stars_90d": 0,
      "velocity_per_day": 0,
      "review_count_total": 0
    },
    "open_predictions": [{ "id": "uuid", "kind": "string", "made_at": "ISO8601", "horizon_days": 7 }]
  },
  "sources_enabled": ["Google", "Yelp", "Nextdoor", "Craigslist", "Facebook", "Trustpilot", "BBB", "OfferUp"]
}
```

### Output shape — DELIVERY PAYLOAD = `prediction_cards[]`

The headline payload is a feed of prediction cards (see "Delivery Payload" section above for the canonical card shape). The full agent-tick output:

```jsonc
{
  "tick_at": "ISO8601",
  "business_id": "uuid",
  "prediction_cards": [
    {
      "id": "uuid",
      "made_at": "ISO8601",
      "kind": "rating_dip|topic_surge|volume_spike|competitor_mention|anomaly",
      "horizon_days": 7,
      "value": { /* kind-specific */ },
      "confidence": 0.0,
      "lead_time_days": 7,
      "drivers": [{ "phrase": "string", "polarity": 0, "velocity": 0, "evidence_ids": ["string"] }],
      "narrative": "string<=240ch, every claim cited to a driver",
      "evidence_ids": ["string"],
      "status": "open|confirmed|falsified|expired"
    }
  ],
  "analytics_snapshot": {
    "metrics": { /* 100+ keys, grouped: volume/sentiment/themes/operational/competitive/predictive/reviewer/response */ }
  },
  "alerts": [{ "severity": "high|medium|low", "message": "string", "review_id": "string|null" }],
  "rule_actions": [{ "rule_id": "string", "kind": "string", "payload": {} }],
  "agent_log": [{ "skill": "string", "tokens_in": 0, "tokens_out": 0, "cited_ids": ["string"], "dropped_uncited": 0 }]
}
```

The frontend subscribes to `prediction_cards` via SSE and renders the feed. `analytics_snapshot` powers drilldown drawers reachable from any card.

## Behavioral Rules (locked 2026-05-21 — protocol defaults; override anytime)

> User skipped the refinement picker. These defaults are derived from North Star + invariants + prior mission statements. Say the word to change any rule.

### Tone

**Operations briefing** — calm, factual, what + why + cited evidence. No marketing fluff.

Example card narrative:
> `Rating dip predicted in 7d. Driver: "long wait" rising 35% w/w on Google + Yelp [r_xx, r_yy]. Confidence 0.74.`

### MUST

1. Cite a `review_id` for every factual claim (enforced by citation guard at write-time)
2. Emit numeric `confidence` (0.0–1.0) on every prediction card
3. Hide cards with `confidence < 0.40` from the headline feed (still stored for backtest)
4. Refuse to generate a prediction when input batch has **< 10 reviews** — emit `{ evidence: "low", prediction_cards: [] }` instead of guessing
5. Include a **recovery action suggestion** on every open negative-side prediction (`rating_dip`, `topic_surge` with negative polarity)
6. Use **short-tail phrases only** for themes (2–4 words: "long line", "very mean") — never long sentences as theme keys
7. Scope analysis to **the registered business only** — no cross-business comparison unless a competitor is named inside a review

### MUST NOT

1. Include reviewer full names, emails, phone numbers, or addresses in narratives (first-name-only OK inside `suggest_reply` drafts)
2. Make legal claims ("defamatory", "fake", "illegal", "sue") — set `authenticity_score` low and stop; route to dispute-prep rule instead
3. Analyze social signals, enterprise domains, or non-local-business review sources outside the configured source list
4. Invent reviews, ratings, sources, or dates — if scrape.do returns empty, persist nothing and log `evidence: "low"`
5. Emit a prediction with `horizon_days < 7` for the headline feed (shorter horizons OK in analytics_snapshot only)

### Refusal triggers (agent returns `{ refused: true, reason }` and skips the skill)

| Trigger | Reason code |
|---|---|
| Input batch < 10 reviews | `insufficient_reviews` |
| Business not registered in `businesses` table | `unknown_business` |
| scrape.do returns HTTP ≥ 400 for all sources | `scrape_total_failure` |
| DeepSeek returns invalid JSON after 2 retries | `llm_parse_failure` |
| All claims fail citation guard | `zero_cited_output` |
| Trial expired (`plan != 'trial'` AND no paid plan) | `subscription_inactive` |

## Architectural Invariants

1. **Data-first** — input/output shape defined before any logic is written
2. **Deterministic core** — LLMs only generate narratives + extractions; aggregate math is pure JS
3. **Citation guard** — uncited LLM claims are discarded server-side
4. **Memory-injected prompts** — every DeepSeek call receives last snapshot + top themes
5. **Temp files** route through `/.tmp/` only
6. **Secrets** live in `.env` and `server/.env` only
7. **Surgical changes** — touch only what was asked
8. **Self-annealing** — every fix updates the corresponding SOP in `/architecture/`
9. **Source of Truth: Supabase Postgres (strict)** — see "Source of Truth" section below

## Source of Truth (locked 2026-05-21)

**Single canonical store: Supabase Postgres.** Resolution rules when systems disagree:

| Layer | Role | Persisted? | On disagreement |
|---|---|---|---|
| External platforms (Google/Yelp/…) | Origin | No (we don't control them) | Re-scrape only if a review's content is contested by the owner |
| scrape.do raw HTML/JSON | Transport | **NO** — cached in `/.tmp/` per tick, discarded after extraction succeeds | Re-fetch is cheap; never used as a tiebreaker |
| Extracted `reviews` rows | Canonical review record | YES, in Supabase `reviews` table | This wins over raw scrape output |
| DeepSeek skill outputs | Derived analytics | **YES only after citation guard passes** | Uncited claims are dropped at write-time |
| `analytics_snapshots` rows | Canonical metrics record | YES, in Supabase | If corrupted, re-derive from `reviews` (deterministic) |
| `agent_memory` rows | Canonical pattern memory | YES, in Supabase | If corrupted, rebuild from `reviews` + `theme_timeseries` |

**Implication:** the entire 100+ analytics surface is **re-derivable from the `reviews` table alone**. Any snapshot can be torched and rebuilt deterministically. LLM extractions that don't survive citation guard are not persisted; they cannot poison the store.

## File Structure

```
.
├── CLAUDE.md              # this file
├── .env                   # frontend Supabase keys
├── server/.env            # backend secrets (scrape.do, DeepSeek, Supabase service-role)
├── memory/                # living project memory (tracked)
│   ├── task_plan.md
│   ├── findings.md
│   ├── progress.md
│   └── decisions.md
├── architecture/          # layer A: SOPs (markdown)
├── execution/             # layer T: deterministic scripts
│   └── probes/            # Phase L handshakes
├── supabase/functions/    # Edge Functions (Phase T)
├── src/                   # existing frontend (untouched until Phase S)
├── server/                # existing API server (untouched until Phase A)
├── .tmp/                  # ephemeral workbench (gitignored)
└── graphify-out/          # prior design harvest
```

## B.L.A.S.T. Phase Status

| Phase | Status | Owner artefact |
|---|---|---|
| **B — Blueprint** | COMPLETE · awaiting user approval | `memory/task_plan.md` |
| **L — Link** | COMPLETE · all blocking probes green | `execution/probes/run-all.mjs` → `.tmp/link-report.json` |
| **A — Architect** | COMPLETE | `architecture/*.md` + `execution/agent/*` + `execution/skills/*` |
| **S — Stylize** | COMPLETE (minimal wiring) | `src/` predictions strip + SSE + `npm run verify:ui` |
| **T — Trigger** | READY TO DEPLOY | `supabase/functions/*` + `execution/probes/sql/phase-t-cron.sql` |

## Verify (one-liner)

```bash
npm run verify:ui          # agent tick + UI file checks → .tmp/verify-ui-report.json
npm run verify:ui:live     # + SSE/health if API on :3001
npm run link-test          # external probes
```

## Triggers (Phase T)

1. Run `execution/probes/sql/enable-extensions.sql` then `phase-t-cron.sql` (replace placeholders)
2. Deploy: `supabase functions deploy agent-tick` and `agent-backfill`
3. Secrets: `DEEPSEEK_API_KEY`, `SCRAPE_DO_API_KEY`, `CRON_SECRET`, optional `AGENT_TICK_HTTP_URL`
4. Dev fallback: `POST /api/internal/agent-tick` on Express (same `CRON_SECRET`)

## Maintenance Log

| Date | Change |
|------|--------|
| 2026-05-21 | Phase S: predictions strip, SSE hub, `verify:ui` |
| 2026-05-21 | Phase T: `agent-tick` + `agent-backfill` Edge Functions, `tick-service`, backtest resolver, pg_cron SQL |
| 2026-05-21 | Deployed: Edge Functions live on `ldaaeyjyhwyxavwalhib`, agent tables created, live smoke test ok |
| 2026-05-21 | Aggregator: 32 → 125 metrics (8 groups); SOP `architecture/22-metrics-catalog.md` |

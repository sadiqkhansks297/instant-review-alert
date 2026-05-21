# SOP 60 — Realtime Channel (SSE)

## Contract

- **Endpoint:** `GET /api/business/:id/stream` (Express, dev)
- **Hub:** `server/lib/sse-hub.js` — in-process channel map, per-business + `"*"` broadcast
- **Heartbeat:** comment line `: ping <ts>` every 15s (keeps proxies open)
- **Events:**
  - `ready` — `{ business_id, ts }` on connect
  - `prediction_card` — single card matching `prediction_cards[*]` shape
  - `alert` — single alert from `alerts[*]`
  - `tick_complete` — `{ business_id, tick_at, review_count, alert_count, prediction_count }`
- **Frontend hook:** `src/hooks/useAgentStream.ts` — uses native `EventSource`; auto-reconnect by default
- **UI:** `ReviewMonitorTool` shows a "Live" badge once `ready` arrives, prepends new cards/alerts (id-deduped)

## Publishers

`/api/business/scan` calls `publishCard`, `publishAlert`, `publishTick` after persistence so the same payload reaches the requester via JSON **and** any open SSE listeners.

## Phase T migration

Edge Functions running on `pg_cron` cannot hold SSE clients. In Phase T, publishers will write to Supabase Realtime (broadcast channel keyed on `business_id`), and the hook will subscribe via `@supabase/realtime-js` instead of `EventSource`. The event names stay identical.

## Verify

```bash
# Terminal 1
npm --prefix server run dev

# Terminal 2
curl -N http://localhost:3001/api/business/<id>/stream
# expect: "event: ready" + periodic ":ping" lines
```

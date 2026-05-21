# Independence from `agentic-ai/`

The Instant Review Alert root app does **not** import or build from `agentic-ai/`.

## What lives at the root

| Piece | Location |
|-------|----------|
| Review landing | `src/routes/index.tsx` |
| Intent tool | `src/routes/app.tsx`, `src/components/app/ReviewIntentTool.tsx` |
| Shared UI theme | `src/styles/ss-theme.css` |
| API (scrape.do, DeepSeek, Supabase) | `server/index.js` |
| Secrets | `server/.env` (gitignored) |

## Verify before deleting `agentic-ai/`

```bash
bun run link-test    # scrape_do, deepseek, supabase all true
bun run dev:api      # API on :3001
bun run dev          # app on :8080
```

Open `/` and `/app`. Confirm `server/.env` exists at the root (not only under Early Access Hub).

## Safe to remove

After the checks above, `agentic-ai/` is an archive only. Deleting it does not affect the root app.

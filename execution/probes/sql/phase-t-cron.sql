-- Phase T — pg_cron schedules (run in Supabase SQL Editor after enable-extensions.sql)
-- Replace placeholders before running:
--   YOUR_PROJECT_REF  → e.g. ldaaeyjyhwyxavwalhib
--   YOUR_CRON_SECRET  → same value as CRON_SECRET in Edge secrets / server/.env

-- Requires: CREATE EXTENSION pg_cron; (in enable-extensions.sql)
-- Requires: net extension for http_post (Supabase: Database → Extensions → pg_net)

CREATE EXTENSION IF NOT EXISTS pg_net;

-- One tick per minute for every business scanned in the last 7 days
SELECT cron.unschedule(jobid)
FROM cron.job
WHERE jobname = 'agent-tick-active-businesses';

SELECT cron.schedule(
  'agent-tick-active-businesses',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/agent-tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'YOUR_CRON_SECRET'
    ),
    body := jsonb_build_object('business_id', b.id::text, 'scrape', true)
  )
  FROM businesses b
  WHERE b.last_scanned_at > NOW() - INTERVAL '7 days'
  LIMIT 20;
  $$
);

-- Nightly backtest resolver (no scrape — resolve open cards only)
SELECT cron.unschedule(jobid)
FROM cron.job
WHERE jobname = 'agent-resolve-predictions';

SELECT cron.schedule(
  'agent-resolve-predictions',
  '15 6 * * *',
  $$
  SELECT net.http_post(
    url := 'https://YOUR_PROJECT_REF.supabase.co/functions/v1/agent-tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', 'YOUR_CRON_SECRET'
    ),
    body := jsonb_build_object('business_id', p.business_id::text, 'scrape', false)
  )
  FROM (
    SELECT DISTINCT business_id FROM predictions WHERE status = 'open'
  ) p
  LIMIT 50;
  $$
);

-- View scheduled jobs: SELECT * FROM cron.job;

-- Phase L — run once in Supabase SQL Editor (https://supabase.com/dashboard/project/ldaaeyjyhwyxavwalhib/sql)
-- Enables semantic memory (pgvector) for theme similarity in backtests.

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Semantic theme memory (pgvector)
CREATE TABLE IF NOT EXISTS theme_embeddings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES businesses(id) ON DELETE CASCADE NOT NULL,
  phrase TEXT NOT NULL,
  embedding vector(1536),
  polarity REAL DEFAULT 0,
  mention_count INTEGER DEFAULT 1,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_theme_embeddings_business ON theme_embeddings(business_id);
CREATE INDEX IF NOT EXISTS idx_theme_embeddings_phrase ON theme_embeddings(business_id, phrase);

ALTER TABLE theme_embeddings ENABLE ROW LEVEL SECURITY;

-- Agent tables (if not yet created)
CREATE TABLE IF NOT EXISTS agent_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES businesses(id) ON DELETE CASCADE NOT NULL,
  started_at TIMESTAMPTZ DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  reviews_scanned INTEGER DEFAULT 0,
  status TEXT DEFAULT 'running',
  error TEXT
);

CREATE TABLE IF NOT EXISTS analytics_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES businesses(id) ON DELETE CASCADE NOT NULL,
  taken_at TIMESTAMPTZ DEFAULT NOW(),
  metrics JSONB NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS theme_timeseries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES businesses(id) ON DELETE CASCADE NOT NULL,
  phrase TEXT NOT NULL,
  ts TIMESTAMPTZ DEFAULT NOW(),
  mention_count INTEGER DEFAULT 1,
  polarity REAL DEFAULT 0,
  velocity_w_w REAL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES businesses(id) ON DELETE CASCADE NOT NULL,
  made_at TIMESTAMPTZ DEFAULT NOW(),
  kind TEXT NOT NULL,
  horizon_days INTEGER DEFAULT 7,
  value JSONB DEFAULT '{}',
  confidence REAL DEFAULT 0,
  lead_time_days INTEGER DEFAULT 7,
  drivers JSONB DEFAULT '[]',
  narrative TEXT,
  evidence_ids JSONB DEFAULT '[]',
  status TEXT DEFAULT 'open',
  outcome_recorded_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS automation_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES businesses(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  condition JSONB NOT NULL,
  action JSONB NOT NULL,
  enabled BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_memory (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID REFERENCES businesses(id) ON DELETE CASCADE NOT NULL,
  kind TEXT NOT NULL,
  key TEXT NOT NULL,
  value JSONB DEFAULT '{}',
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(business_id, kind, key)
);

CREATE INDEX IF NOT EXISTS idx_predictions_business_status ON predictions(business_id, status);
CREATE INDEX IF NOT EXISTS idx_snapshots_business_taken ON analytics_snapshots(business_id, taken_at DESC);

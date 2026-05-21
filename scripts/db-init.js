console.log(`
-- SalesSig prospects + intent signals (run in Supabase SQL editor)

CREATE TABLE IF NOT EXISTS agencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  domain TEXT UNIQUE NOT NULL,
  name TEXT,
  services_JSON JSONB,
  signal_playbook_JSON JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS prospects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agency_id UUID REFERENCES agencies(id) ON DELETE SET NULL,
  domain TEXT NOT NULL,
  company_name TEXT,
  industry TEXT,
  spend_eligibility_score INTEGER,
  readiness_level TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  last_audited_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS spend_intent_signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id UUID REFERENCES prospects(id) ON DELETE CASCADE NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL,
  signal_name TEXT NOT NULL,
  evidence_snippet TEXT,
  spend_impact TEXT DEFAULT 'Medium',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
`);

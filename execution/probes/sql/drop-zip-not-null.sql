-- Drop the NOT NULL constraint on businesses.zip so name-only scans persist.
-- Safe to run multiple times.
ALTER TABLE public.businesses
  ALTER COLUMN zip DROP NOT NULL;

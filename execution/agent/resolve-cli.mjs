#!/usr/bin/env node
/** Resolve open predictions for a business. Usage: node execution/agent/resolve-cli.mjs <business_id> */
import { createClient } from "@supabase/supabase-js";
import { getEnv } from "../lib/env.mjs";
import { resolvePredictions } from "./resolve-predictions.mjs";

const businessId = process.argv[2];
if (!businessId) {
  console.error("Usage: node execution/agent/resolve-cli.mjs <business_id>");
  process.exit(1);
}

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = getEnv();
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY required in server/.env");
  process.exit(1);
}

const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const result = await resolvePredictions(sb, businessId);
console.log(JSON.stringify(result, null, 2));

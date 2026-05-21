import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

export function serviceClient() {
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  return createClient(url, key, { auth: { persistSession: false } });
}

export function assertCronSecret(req: Request) {
  const expected = Deno.env.get("CRON_SECRET");
  if (!expected) return;
  const got = req.headers.get("x-cron-secret") ?? new URL(req.url).searchParams.get("secret");
  if (got !== expected) {
    throw new Response(JSON.stringify({ error: "unauthorized" }), { status: 401 });
  }
}

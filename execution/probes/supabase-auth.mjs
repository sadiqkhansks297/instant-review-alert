import { env } from "./_env.mjs";

export async function probeSupabaseAuth() {
  const url = env.VITE_SUPABASE_URL || env.SUPABASE_URL;
  const anon = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    return { ok: false, error: "VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY missing in .env" };
  }

  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: anon },
      signal: AbortSignal.timeout(10000),
    });
    return {
      ok: res.status === 200 || res.status === 204,
      status: res.status,
      url,
      error: res.ok ? null : `HTTP ${res.status}`,
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await probeSupabaseAuth();
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}

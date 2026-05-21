import { env } from "./_env.mjs";

const AGENT_TABLES = [
  "profiles",
  "businesses",
  "reviews",
  "review_alerts",
  "micro_themes",
];

async function restHead(table) {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false, error: "Supabase service credentials missing" };

  const res = await fetch(`${url}/rest/v1/${table}?select=id&limit=1`, {
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      Prefer: "count=exact",
    },
    signal: AbortSignal.timeout(15000),
  });

  const exists = res.status === 200 || res.status === 206 || res.status === 204;
  return {
    table,
    ok: res.status < 500,
    status: res.status,
    exists,
    note: !exists ? "table missing — run db-init SQL + enable-extensions.sql" : null,
  };
}

export async function probeSupabase() {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return { ok: false, error: "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing" };
  }

  try {
    const health = await fetch(`${env.SUPABASE_URL}/rest/v1/`, {
      headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY },
      signal: AbortSignal.timeout(10000),
    });

    const tables = [];
    for (const t of AGENT_TABLES) {
      tables.push(await restHead(t));
    }

    const allReachable = health.status < 500;
    const coreTables = tables.filter((t) => ["profiles", "businesses", "reviews"].includes(t.table));
    const coreOk = coreTables.every((t) => t.ok);

    return {
      ok: allReachable && coreOk,
      rest_status: health.status,
      tables,
      error: coreOk ? null : "One or more core tables missing — run SQL from server/scripts/db-init.js",
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await probeSupabase();
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}

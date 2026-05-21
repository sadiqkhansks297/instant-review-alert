import { env } from "./_env.mjs";

/**
 * pgvector + pg_cron cannot be verified via PostgREST alone.
 * This probe checks for agent tables that depend on extensions and returns
 * actionable SQL if theme_embeddings (vector) is not yet created.
 */
export async function probeSupabaseExtensions() {
  const url = env.SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return { ok: false, error: "Supabase credentials missing" };

  const headers = { apikey: key, Authorization: `Bearer ${key}` };

  try {
    const vectorTable = await fetch(`${url}/rest/v1/theme_embeddings?select=id&limit=0`, {
      headers,
      signal: AbortSignal.timeout(10000),
    });

    const vectorTableReady = vectorTable.status === 200;

    return {
      ok: true,
      pgvector: {
        ready: vectorTableReady,
        note: vectorTableReady
          ? "theme_embeddings table reachable"
          : "Run execution/probes/sql/enable-extensions.sql in Supabase SQL editor",
      },
      pg_cron: {
        ready: null,
        note: "Verify in Dashboard → Database → Extensions → pg_cron enabled; schedule in Phase T",
      },
      edge_functions: {
        note: "Deploy agent-tick in Phase T; reachability probed then",
      },
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await probeSupabaseExtensions();
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}

/**
 * Phase T — autonomous tick per business.
 * Invoke: POST { "business_id": "uuid" } with header x-cron-secret (if CRON_SECRET set).
 * pg_cron schedules via execution/probes/sql/phase-t-cron.sql
 */
import { assertCronSecret, serviceClient } from "../_shared/supabase.ts";

const EXPRESS_FALLBACK = Deno.env.get("AGENT_TICK_HTTP_URL");

async function runViaHttp(businessId: string) {
  const url = EXPRESS_FALLBACK!.replace(/\/$/, "");
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  const secret = Deno.env.get("CRON_SECRET");
  if (secret) headers["x-cron-secret"] = secret;
  const res = await fetch(`${url}/api/internal/agent-tick`, {
    method: "POST",
    headers,
    body: JSON.stringify({ business_id: businessId, skills_enabled: Deno.env.get("AGENT_SKILLS") === "true" }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

Deno.serve(async (req) => {
  try {
    assertCronSecret(req);
    const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};
    const businessId = body.business_id ?? new URL(req.url).searchParams.get("business_id");
    if (!businessId) {
      return new Response(JSON.stringify({ error: "business_id required" }), { status: 400 });
    }

    if (EXPRESS_FALLBACK) {
      const data = await runViaHttp(businessId);
      return new Response(JSON.stringify({ ok: true, via: "http", ...data }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    // In-process tick: dynamic import tick-service (Node ESM — requires Supabase Node-compat runtime)
    const mod = await import("../../../execution/agent/tick-service.mjs");
    const sb = serviceClient();
    const tickOut = await mod.runBusinessTick(sb, businessId, {
      skillsEnabled: Deno.env.get("AGENT_SKILLS") === "true",
      scrape: body.scrape !== false,
      maxSources: Number(Deno.env.get("SCRAPE_MAX_SOURCES") ?? "5"),
    });

    return new Response(
      JSON.stringify({
        ok: !tickOut.refused,
        refused: tickOut.refused ?? false,
        reason: tickOut.reason,
        prediction_cards: tickOut.prediction_cards?.length ?? 0,
        alerts: tickOut.alerts?.length ?? 0,
      }),
      { headers: { "Content-Type": "application/json" } },
    );
  } catch (e) {
    if (e instanceof Response) return e;
    return new Response(JSON.stringify({ error: String(e?.message ?? e) }), { status: 500 });
  }
});

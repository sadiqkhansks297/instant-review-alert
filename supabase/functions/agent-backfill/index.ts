/**
 * Phase T — 12-month historical scrape for one business.
 * POST { "business_id": "uuid" } or { "name": "...", "zip": "..." }
 */
import { assertCronSecret, serviceClient } from "../_shared/supabase.ts";

Deno.serve(async (req) => {
  try {
    assertCronSecret(req);
    const body = await req.json().catch(() => ({}));
    const sb = serviceClient();

    let name = body.name;
    let zip = body.zip;
    let businessId = body.business_id;

    if (businessId) {
      const { data: biz } = await sb.from("businesses").select("name, zip").eq("id", businessId).single();
      if (!biz) return new Response(JSON.stringify({ error: "unknown_business" }), { status: 404 });
      name = biz.name;
      zip = biz.zip;
    }

    if (!name || !zip) {
      return new Response(JSON.stringify({ error: "business_id or name+zip required" }), { status: 400 });
    }

    const mod = await import("../../../execution/agent/backfill.mjs");
    const result = await mod.runBackfill(name, zip);

    if (businessId && result.reviews_batch?.length) {
      const rows = result.reviews_batch.map((r: Record<string, unknown>) => ({
        business_id: businessId,
        source: r.source,
        stars: r.stars,
        review_text: r.text,
        reviewer_name: (r as { reviewer_name?: string; reviewer?: string }).reviewer_name ?? (r as { reviewer?: string }).reviewer ?? null,
        scraped_at: r.scraped_at,
      }));
      await sb.from("reviews").insert(rows);
      await sb.from("businesses").update({ last_scanned_at: new Date().toISOString() }).eq("id", businessId);
    }

    return new Response(
      JSON.stringify({ ok: true, count: result.count, business_id: businessId ?? null }),
      { headers: { "Content-Type": "application/json" } },
    );
  } catch (e) {
    if (e instanceof Response) return e;
    return new Response(JSON.stringify({ error: String(e?.message ?? e) }), { status: 500 });
  }
});

/**
 * Vercel serverless function: POST /api/analyze
 *
 * In local dev, Vite proxies /api → Express on :3001 which handles this route.
 * On Vercel, the SSR entry (api/index.js) only renders pages — it has no Express
 * routes. This file exposes /api/analyze as a real Vercel Function so the
 * frontend's fetch() call works in production.
 *
 * Environment variables required (set in Vercel dashboard → Settings → Environment Variables):
 *   SCRAPE_DO_API_KEY          ← required for scraping
 *   DEEPSEEK_API_KEY           ← required for AI pattern mining
 *   SUPABASE_URL               ← optional (enables 24h caching)
 *   SUPABASE_SERVICE_ROLE_KEY  ← optional (enables 24h caching)
 */

import { createClient } from "@supabase/supabase-js";
import { runAnalyze } from "../server/lib/analyze-run.js";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json",
};

function json(res, status, payload) {
  res.writeHead(status, CORS);
  res.end(JSON.stringify(payload));
}

export default async function handler(req, res) {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS);
    res.end();
    return;
  }

  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  // Vercel parses JSON bodies automatically when Content-Type: application/json
  let body = req.body ?? {};
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return json(res, 400, { error: "Invalid JSON body" });
    }
  }

  const urls = (body.urls || []).map((u) => String(u).trim()).filter(Boolean);

  if (urls.length === 0) return json(res, 400, { error: "Provide 1\u20133 review URLs" });
  if (urls.length > 3) return json(res, 400, { error: "Maximum 3 URLs" });

  // Guard: scrape.do key must be configured in Vercel env vars
  const scrapeKey = process.env.SCRAPE_DO_API_KEY;
  if (!scrapeKey || scrapeKey.includes("YOUR_")) {
    return json(res, 503, {
      error: "Scraping service not configured",
      details:
        "SCRAPE_DO_API_KEY is missing. Go to Vercel \u2192 Project \u2192 Settings \u2192 Environment Variables and add it.",
    });
  }

  // Optional Supabase for 24h caching (gracefully skipped if not set)
  let supabase = null;
  const sbUrl = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (sbUrl && sbKey && !sbUrl.includes("YOUR_")) {
    supabase = createClient(sbUrl, sbKey, { auth: { persistSession: false } });
  }

  console.log(`[Analyze Fn] ${urls.length} URL(s):`, urls);
  try {
    const report = await runAnalyze(urls, supabase);
    console.log(
      `[Analyze Fn] done \u2014 ${report.review_count} reviews, ${report.pattern_count} patterns${report.cached ? " (cached)" : ""}`,
    );
    return json(res, 200, report);
  } catch (err) {
    console.error("[Analyze Fn] error:", err.message);
    return json(res, 500, { error: "Analysis failed", details: err.message });
  }
}

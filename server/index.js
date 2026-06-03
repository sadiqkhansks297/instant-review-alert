import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import axios from "axios";
import { createClient } from "@supabase/supabase-js";
import ws from "ws";
import { analyzeReviewsWithDeepSeek, scrapeDoFetch } from "./lib/review-scan.js";
import { scrapeBusinessReviews } from "../execution/lib/scrape.mjs";
import { runAgentTick, tickToLegacyPayload } from "./lib/agent-run.js";
import { subscribe, publishCard, publishTick, publishAlert } from "./lib/sse-hub.js";
import { runBusinessTick } from "../execution/agent/tick-service.mjs";
import { runAnalyze } from "./lib/analyze-run.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
let supabase = null;

if (supabaseUrl && supabaseServiceRole && !supabaseUrl.includes("YOUR_")) {
  supabase = createClient(supabaseUrl, supabaseServiceRole, {
    auth: { persistSession: false },
    realtime: { transport: ws },
  });
}

app.get("/api/health", (_req, res) => {
  res.json({
    status: "healthy",
    supabaseConnected: !!supabase,
    timestamp: new Date().toISOString(),
  });
});

function hostnameFromUrl(urlString) {
  try {
    return new URL(urlString).hostname;
  } catch {
    return urlString.replace(/^https?:\/\//, "").split("/")[0];
  }
}

app.post("/api/linkedin/intent", async (req, res) => {
  let { linkedinUrl } = req.body;
  if (!linkedinUrl) {
    return res.status(400).json({ error: "linkedinUrl parameter is required" });
  }

  linkedinUrl = linkedinUrl.trim();
  if (!/^https?:\/\//i.test(linkedinUrl)) {
    linkedinUrl = "https://" + linkedinUrl;
  }

  console.log(`[LinkedIn Scan] ${linkedinUrl}`);

  try {
    let scrapedContent = "";
    const scrapeDoToken = process.env.SCRAPE_DO_API_KEY;

    if (!scrapeDoToken || scrapeDoToken.includes("YOUR_")) {
      console.log("[scrape.do] unconfigured — using mock corpus");
      scrapedContent = `
# Sample LinkedIn Profile
Recent posts mention scaling outbound, frustration with lead quality, and interest in review reputation tools.
Bio emphasizes growth and ROI-focused marketing.
      `;
    } else {
      try {
        scrapedContent = await scrapeDoFetch(linkedinUrl, scrapeDoToken, { render: true });
      } catch (err) {
        console.warn("[scrape.do] linkedin fetch failed:", err.message);
        scrapedContent = "";
      }
    }

    let playbookResult = { signals: [] };
    const deepseekKey = process.env.DEEPSEEK_API_KEY;

    if (!deepseekKey || deepseekKey.includes("YOUR_")) {
      console.log("[DeepSeek] unconfigured — using mock signals");
      playbookResult = {
        signals: [
          {
            id: "sig-1",
            category: "opinions",
            status: "gap_detected",
            signal_name: "Frustration with slow review response times",
            evidence_snippet: "Posted about losing customers when bad reviews sit unanswered.",
          },
        ],
      };
    } else {
      const prompt = `You are an expert Social Intent Analyst. Analyze this LinkedIn profile markdown:
${scrapedContent}

Extract buying intent signals from their words. Respond ONLY with JSON:
{
  "signals": [
    {
      "id": "unique-id",
      "category": "opinions|polls|posts|comments|articles|bio",
      "status": "gap_detected|warning",
      "signal_name": "Short signal description",
      "evidence_snippet": "Exact wording or context"
    }
  ]
}
Generate at least 12 diverse signals across categories.`;

      const dsResponse = await axios.post(
        "https://api.deepseek.com/chat/completions",
        {
          model: "deepseek-chat",
          messages: [{ role: "user", content: prompt }],
          response_format: { type: "json_object" },
          temperature: 0.1,
        },
        { headers: { Authorization: `Bearer ${deepseekKey}` } },
      );

      playbookResult = JSON.parse(dsResponse.data.choices[0].message.content);
    }

    const signals = (playbookResult.signals || []).map((s, i) => ({
      ...s,
      id: s.id || `sig-${i + 1}`,
      prospect_domain: hostnameFromUrl(linkedinUrl),
    }));

    const gapCount = signals.filter((s) => s.status === "gap_detected").length;
    const score = Math.min(99, Math.max(60, 70 + gapCount * 2));

    const prospectPayload = {
      domain: hostnameFromUrl(linkedinUrl),
      company_name: "LinkedIn Profile Insight",
      industry: "Professional",
      spend_eligibility_score: score,
      readiness_level: score >= 85 ? "Hot" : score >= 70 ? "Warm" : "Cold",
    };

    let savedProspect = { id: `linkedin-${Date.now()}`, ...prospectPayload };
    let savedSignals = signals;

    if (supabase) {
      const { data: pros, error: prosErr } = await supabase
        .from("prospects")
        .insert({
          agency_id: null,
          ...prospectPayload,
          last_audited_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (!prosErr && pros) {
        savedProspect = pros;
        const payload = signals.map((s) => ({
          prospect_id: pros.id,
          category: s.category,
          status: s.status,
          signal_name: s.signal_name,
          evidence_snippet: s.evidence_snippet,
          spend_impact: "Medium",
        }));

        const { data: sigs, error: sigsErr } = await supabase
          .from("spend_intent_signals")
          .insert(payload)
          .select();

        if (!sigsErr && sigs?.length) {
          savedSignals = sigs;
        }
      } else if (prosErr) {
        console.error("[Supabase] prospect insert:", prosErr.message);
      }
    }

    res.json({
      success: true,
      prospect: savedProspect,
      signals: savedSignals,
    });
  } catch (error) {
    console.error("[Intent Parsing Error]:", error.message);
    res.status(500).json({
      error: "Internal Server Error during intent generation",
      details: error.message,
    });
  }
});

app.post("/api/analyze", async (req, res) => {
  const urls = (req.body.urls || []).map((u) => String(u).trim()).filter(Boolean);
  if (urls.length === 0) {
    return res.status(400).json({ error: "Provide 1–3 review URLs" });
  }
  if (urls.length > 3) {
    return res.status(400).json({ error: "Maximum 3 URLs" });
  }

  console.log(`[Analyze] ${urls.length} URL(s)…`);
  try {
    const report = await runAnalyze(urls, supabase);
    console.log(
      `[Analyze] done: ${report.review_count} reviews, ${report.pattern_count} patterns${report.cached ? " (cached)" : ""}`,
    );
    res.json(report);
  } catch (err) {
    console.error("[Analyze]", err.message);
    res.status(500).json({ error: "Analysis failed", details: err.message });
  }
});

app.post("/api/business/scan", async (req, res) => {
  const { businessName, userId } = req.body;
  if (!businessName?.trim()) {
    return res.status(400).json({ error: "businessName is required" });
  }

  const name = businessName.trim();
  const deepseekKey = process.env.DEEPSEEK_API_KEY;

  try {
    console.log(`[Business Scan] scraping ${name} (target 100+ reviews)…`);
    const scraped = await scrapeBusinessReviews(name, {
      maxSources: Number(process.env.SCRAPE_MAX_SOURCES || 5),
      target: 100,
      cap: 300,
    });
    if (scraped._meta) console.log("[Business Scan] sources:", scraped._meta);
    const reviews = scraped.map((r) => ({
      id: r.id,
      source: r.source,
      stars: r.stars,
      text: r.text,
      reviewer: r.reviewer_name ?? r.reviewer ?? null,
      scraped_at: r.scraped_at,
    }));
    console.log(`[Business Scan] ${reviews.length} unique reviews`);

    let business = { id: `local-${Date.now()}`, name, user_id: userId || null };
    let analysis = { alerts: [], micro_themes: [], prediction_cards: [], agent_log: [] };

    if (reviews.length >= 5) {
      try {
        const tickOut = await runAgentTick({
          business,
          reviews,
          useSkills: Boolean(deepseekKey),
        });
        analysis = tickToLegacyPayload(tickOut);
        if (tickOut.refused) console.warn("[Agent]", tickOut.reason);
        if (tickOut.evidence_note === "limited_sample") {
          console.log(`[Business Scan] limited mode: ${reviews.length} reviews (predictions need 10+)`);
        }
      } catch (agentErr) {
        console.warn("[Business Scan] agent skills failed, deterministic fallback:", agentErr.message);
        const tickOut = await runAgentTick({ business, reviews, useSkills: false });
        analysis = tickToLegacyPayload(tickOut);
      }
    } else {
      analysis = {
        alerts: [],
        micro_themes: [],
        prediction_cards: [],
        growth_actions: [],
        agent_log: [],
        evidence_note: "insufficient_reviews",
      };
    }

    let savedReviews = reviews;
    let savedAlerts = analysis.alerts || [];
    let savedThemes = analysis.micro_themes || [];
    let savedPredictions = analysis.prediction_cards || [];

    if (supabase) {
      const { data: biz, error: bizErr } = await supabase
        .from("businesses")
        .insert({
          name,
          user_id: userId || null,
          last_scanned_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (!bizErr && biz) {
        business = biz;
        const reviewRows = reviews.map((r) => ({
          business_id: biz.id,
          source: r.source,
          stars: r.stars,
          review_text: r.text,
          reviewer_name: r.reviewer,
          scraped_at: r.scraped_at,
        }));

        const { data: revs, error: revErr } = await supabase
          .from("reviews")
          .insert(reviewRows)
          .select();

        if (!revErr && revs) {
          savedReviews = revs.map((r) => ({
            id: r.id,
            source: r.source,
            stars: r.stars,
            text: r.review_text,
            reviewer: r.reviewer_name,
            scraped_at: r.scraped_at,
          }));

          const idMap = new Map(reviews.map((r, i) => [r.id, revs[i]?.id]));

          const alertRows = (analysis.alerts || []).map((a) => ({
            business_id: biz.id,
            review_id: idMap.get(a.review_id) || null,
            severity: a.severity || "high",
            message: a.message,
            source: a.source,
            stars: a.stars,
            excerpt: a.excerpt,
          }));

          if (alertRows.length) {
            const { data: alerts } = await supabase.from("review_alerts").insert(alertRows).select();
            if (alerts) savedAlerts = alerts;
          }

          const themeRows = (analysis.micro_themes || []).map((t) => ({
            business_id: biz.id,
            phrase: t.phrase,
            mention_count: t.count || 1,
            sources: t.sources || [],
          }));

          if (themeRows.length) {
            const { data: themes } = await supabase.from("micro_themes").insert(themeRows).select();
            if (themes) {
              savedThemes = themes.map((t) => ({
                phrase: t.phrase,
                count: t.mention_count,
                sources: t.sources,
              }));
            }
          }

          const predRows = savedPredictions.map((p) => ({
            business_id: biz.id,
            made_at: p.made_at ?? new Date().toISOString(),
            kind: p.kind,
            horizon_days: p.horizon_days ?? 7,
            value: p.value ?? {},
            confidence: p.confidence ?? 0,
            lead_time_days: p.lead_time_days ?? 7,
            drivers: p.drivers ?? [],
            narrative: p.narrative ?? "",
            evidence_ids: p.evidence_ids ?? [],
            status: p.status ?? "open",
          }));

          if (predRows.length && supabase) {
            const { data: preds, error: predErr } = await supabase.from("predictions").insert(predRows).select();
            if (!predErr && preds) savedPredictions = preds;
            else if (predErr && !predErr.message.includes("does not exist")) {
              console.warn("[Supabase] predictions:", predErr.message);
            }
          }
        }
      } else if (bizErr) {
        console.error("[Supabase] business:", bizErr.message);
      }
    }

    const channelId = String(business.id);
    for (const card of savedPredictions) publishCard(channelId, card);
    for (const alert of savedAlerts) publishAlert(channelId, alert);
    publishTick(channelId, {
      business_id: channelId,
      tick_at: new Date().toISOString(),
      review_count: savedReviews.length,
      alert_count: savedAlerts.length,
      prediction_count: savedPredictions.length,
    });

    res.json({
      success: true,
      business,
      reviews: savedReviews,
      alerts: savedAlerts,
      micro_themes: savedThemes,
      prediction_cards: savedPredictions,
      growth_actions: analysis.growth_actions ?? [],
      agent_log: analysis.agent_log,
    });
  } catch (error) {
    console.error("[Business Scan]", error.message);
    res.status(500).json({ error: "Scan failed", details: error.message });
  }
});

app.get("/api/business/:id/stream", (req, res) => {
  subscribe(req, res, String(req.params.id));
});

function assertCronSecret(req) {
  const expected = process.env.CRON_SECRET;
  if (!expected) return true;
  const got = req.headers["x-cron-secret"];
  return got === expected;
}

app.post("/api/internal/agent-tick", async (req, res) => {
  if (!assertCronSecret(req)) {
    return res.status(401).json({ error: "unauthorized" });
  }
  if (!supabase) {
    return res.status(503).json({ error: "Supabase not configured" });
  }

  const { business_id: businessId, skills_enabled: skillsEnabled, scrape = true } = req.body ?? {};
  if (!businessId) {
    return res.status(400).json({ error: "business_id required" });
  }

  try {
    const tickOut = await runBusinessTick(supabase, businessId, {
      skillsEnabled: Boolean(skillsEnabled),
      scrape: scrape !== false,
      maxSources: Number(process.env.SCRAPE_MAX_SOURCES || 5),
    });

    const channelId = String(businessId);
    for (const card of tickOut.prediction_cards ?? []) publishCard(channelId, card);
    for (const alert of tickOut.alerts ?? []) publishAlert(channelId, alert);
    publishTick(channelId, {
      business_id: channelId,
      tick_at: tickOut.tick_at ?? new Date().toISOString(),
      refused: tickOut.refused ?? false,
      prediction_count: tickOut.prediction_cards?.length ?? 0,
      alert_count: tickOut.alerts?.length ?? 0,
    });

    res.json({
      ok: !tickOut.refused,
      refused: tickOut.refused ?? false,
      reason: tickOut.reason,
      prediction_cards: tickOut.prediction_cards?.length ?? 0,
      alerts: tickOut.alerts?.length ?? 0,
      metric_count: tickOut.analytics_snapshot?.metric_count ?? 0,
    });
  } catch (error) {
    console.error("[Internal Tick]", error.message);
    res.status(500).json({ error: "tick failed", details: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`SalesSig API listening at http://localhost:${PORT}`);
});

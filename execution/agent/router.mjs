/**
 * Navigation layer — routes AgentTickInput through tools + skills in order.
 * No business logic here; only orchestration.
 */

import { aggregateMetrics } from "./aggregator.mjs";
import { buildNumericForecasts } from "./forecast.mjs";
import { evaluateRules, DEFAULT_RULES } from "./rules.mjs";
import { getSkill } from "../skills/index.mjs";
import { randomUUID } from "crypto";

const MIN_REVIEWS_ANALYSIS = 5;
const MIN_REVIEWS_PREDICTIONS = 10;
const HORIZON_DAYS = 7;
const FEED_CONFIDENCE_MIN = 0.4;

export function checkRefusal(input) {
  if (input.reviews_batch.length < MIN_REVIEWS_ANALYSIS) {
    return { refused: true, reason: "insufficient_reviews", evidence: "low" };
  }
  if (!input.business?.id) {
    return { refused: true, reason: "unknown_business" };
  }
  return null;
}

export async function routeTick(input, { skillsEnabled = true } = {}) {
  const refusal = checkRefusal(input);
  if (refusal) return { ...refusal, prediction_cards: [], agent_log: [] };

  const agentLog = [];
  const newReviews = input.reviews_batch.filter((r) => r.is_new);

  let themes = [];
  let skillOutputs = {};

  if (skillsEnabled && process.env.DEEPSEEK_API_KEY) {
    try {
      const themeRes = await getSkill("extract_themes")(input);
      agentLog.push(logEntry(themeRes));
      themes = themeRes.output.themes ?? [];
      skillOutputs.themes = themes;
    } catch (err) {
      console.warn("[router] extract_themes:", err.message);
      themes = deterministicThemes(input.reviews_batch);
      skillOutputs.themes = themes;
    }

    try {
      const anomalyRes = await getSkill("detect_anomaly")(input);
      agentLog.push(logEntry(anomalyRes));
      skillOutputs.anomalies = anomalyRes.output.anomalies ?? [];
    } catch (err) {
      console.warn("[router] detect_anomaly:", err.message);
      skillOutputs.anomalies = [];
    }

    try {
      const growthRes = await getSkill("growth_actions")(input, themes);
      agentLog.push(logEntry(growthRes));
      skillOutputs.growth_actions = growthRes.output.actions ?? [];
    } catch (err) {
      console.warn("[router] growth_actions:", err.message);
      skillOutputs.growth_actions = [];
    }
  } else {
    themes = deterministicThemes(input.reviews_batch);
    skillOutputs.growth_actions = [];
  }

  const { metrics, metric_count } = aggregateMetrics(input.reviews_batch, themes, input.memory);
  const forecasts = buildNumericForecasts(
    input.reviews_batch,
    input.memory,
    HORIZON_DAYS,
    metrics.predictive ?? {},
  );

  let narrativeRating = null;
  if (skillsEnabled && forecasts.rating_dip?.trigger) {
    try {
      const predRes = await getSkill("predict_trend")(input, forecasts.rating_dip.value);
      agentLog.push(logEntry(predRes));
      narrativeRating = predRes.output;
    } catch (err) {
      console.warn("[router] predict_trend:", err.message);
    }
  }

  const riskScore = metrics.predictive?.risk_score ?? 50;
  if (skillsEnabled) {
    try {
      const riskRes = await getSkill("score_risk")( input, riskScore);
      agentLog.push(logEntry(riskRes));
      skillOutputs.risk = riskRes.output;
    } catch (err) {
      console.warn("[router] score_risk:", err.message);
    }
  }

  let prediction_cards = buildPredictionCards({
    forecasts,
    themes,
    narrativeRating,
    skillOutputs,
    tick_at: input.tick_at,
    reviews: input.reviews_batch,
  });
  if (input.reviews_batch.length < MIN_REVIEWS_PREDICTIONS) {
    prediction_cards = [];
  }

  const { alerts, rule_actions } = evaluateRules({
    newReviews,
    themes,
    forecasts,
    customRules: [],
  });

  const limited =
    input.reviews_batch.length < MIN_REVIEWS_PREDICTIONS
      ? { evidence_note: "limited_sample", review_count: input.reviews_batch.length }
      : {};

  return {
    tick_at: input.tick_at,
    business_id: input.business.id,
    ...limited,
    prediction_cards: prediction_cards.filter((c) => c.confidence >= FEED_CONFIDENCE_MIN),
    analytics_snapshot: { taken_at: input.tick_at, metrics, metric_count },
    alerts,
    rule_actions,
    growth_actions: skillOutputs.growth_actions ?? [],
    agent_log: agentLog,
    _all_predictions: prediction_cards,
  };
}

function logEntry(res) {
  return {
    skill: res.skill,
    tokens_in: res.tokens_in,
    tokens_out: res.tokens_out,
    cited_ids: res.cited_ids ?? [],
    dropped_uncited: res.dropped_uncited ?? 0,
  };
}

function buildPredictionCards({ forecasts, themes, narrativeRating, skillOutputs, tick_at, reviews = [] }) {
  const cards = [];
  const made_at = tick_at || new Date().toISOString();
  const newestNeg = [...reviews]
    .sort((a, b) => new Date(b.scraped_at) - new Date(a.scraped_at))
    .filter((r) => r.stars <= 2);

  if (forecasts.crisis_pressure?.trigger) {
    const cp = forecasts.crisis_pressure;
    const evidenceIds = newestNeg.slice(0, 3).map((r) => r.id);
    cards.push({
      id: randomUUID(),
      made_at,
      kind: "anomaly",
      horizon_days: HORIZON_DAYS,
      value: cp.value,
      confidence: cp.confidence,
      lead_time_days: HORIZON_DAYS,
      drivers: [
        {
          phrase: "24h crisis pressure",
          polarity: -0.7,
          velocity: cp.value.crisis_pressure_24h_pct / 100,
          evidence_ids: evidenceIds,
        },
      ],
      narrative: `Crisis pressure ${cp.value.crisis_pressure_24h_pct}% negative in 24h (${cp.value.negative_last_24h}/${cp.value.reviews_last_24h}). Dip likely in ${HORIZON_DAYS}d.`,
      evidence_ids: evidenceIds,
      status: "open",
      recovery_action: "Respond to all negative reviews from the last 24 hours within 4 hours.",
    });
  }

  if (forecasts.negative_streak?.trigger) {
    const ns = forecasts.negative_streak;
    const streakIds = ns.value.evidence_ids ?? newestNeg.slice(0, ns.value.streak_negative_newest).map((r) => r.id);
    const slopePart = forecasts.rating_dip?.value?.slope_per_tick;
    cards.push({
      id: randomUUID(),
      made_at,
      kind: "rating_dip",
      horizon_days: HORIZON_DAYS,
      value: {
        ...forecasts.rating_dip?.value,
        streak_negative_newest: ns.value.streak_negative_newest,
        signal: "negative_streak_newest",
      },
      confidence: ns.confidence,
      lead_time_days: HORIZON_DAYS,
      drivers: streakIds.slice(0, 5).map((id) => {
        const r = reviews.find((x) => x.id === id);
        return {
          phrase: `${r?.stars ?? "?"}★ streak`,
          polarity: -0.6,
          velocity: slopePart ?? -0.1,
          evidence_ids: [id],
        };
      }),
      narrative: `${ns.value.streak_negative_newest} consecutive negative reviews. Rating dip likely in ${HORIZON_DAYS}d.`,
      evidence_ids: streakIds,
      status: "open",
      recovery_action: "Break the streak: personal reply to each consecutive negative review today.",
    });
  }

  if (forecasts.rating_dip?.trigger && !forecasts.negative_streak?.trigger) {
    const conf = forecasts.rating_dip.value?.confidence ?? 0.5;
    cards.push({
      id: randomUUID(),
      made_at,
      kind: "rating_dip",
      horizon_days: HORIZON_DAYS,
      value: forecasts.rating_dip.value,
      confidence: conf,
      lead_time_days: HORIZON_DAYS,
      drivers: (narrativeRating?.drivers ?? []).slice(0, 5),
      narrative: (narrativeRating?.narrative ?? `Rating dip predicted in ${HORIZON_DAYS}d.`).slice(0, 240),
      evidence_ids: collectEvidenceIds(narrativeRating?.drivers, themes),
      status: "open",
      recovery_action: "Reply to recent negative reviews and address wait-time complaints this week.",
    });
  }

  const surgeTheme = themes.find((t) => (t.velocity_w_w ?? 0) > 0.25 && (t.polarity ?? 0) < 0);
  if (forecasts.topic_surge?.trigger || surgeTheme) {
    cards.push({
      id: randomUUID(),
      made_at,
      kind: "topic_surge",
      horizon_days: HORIZON_DAYS,
      value: { phrase: surgeTheme?.phrase ?? "negative theme", neg_rate: forecasts.topic_surge?.value?.neg_rate },
      confidence: surgeTheme ? 0.72 : 0.55,
      lead_time_days: HORIZON_DAYS,
      drivers: surgeTheme
        ? [{ phrase: surgeTheme.phrase, polarity: surgeTheme.polarity ?? -0.5, velocity: surgeTheme.velocity_w_w ?? 0.3, evidence_ids: surgeTheme.review_ids ?? [] }]
        : [],
      narrative: `Topic surge: "${surgeTheme?.phrase ?? "complaints"}" rising. Act within ${HORIZON_DAYS}d.`,
      evidence_ids: surgeTheme?.review_ids ?? [],
      status: "open",
      recovery_action: "Fix the underlying issue driving this phrase before it spreads.",
    });
  }

  for (const a of skillOutputs.anomalies ?? []) {
    if (a.severity !== "high") continue;
    cards.push({
      id: randomUUID(),
      made_at,
      kind: "anomaly",
      horizon_days: HORIZON_DAYS,
      value: { kind: a.kind },
      confidence: 0.65,
      lead_time_days: HORIZON_DAYS,
      drivers: [],
      narrative: (a.reason ?? "Anomaly detected.").slice(0, 240),
      evidence_ids: a.evidence_ids ?? [],
      status: "open",
    });
  }

  return cards;
}

function collectEvidenceIds(drivers, themes) {
  const ids = new Set();
  for (const d of drivers ?? []) {
    for (const id of d.evidence_ids ?? []) ids.add(id);
  }
  for (const t of themes ?? []) {
    for (const id of t.review_ids ?? []) ids.add(id);
  }
  return [...ids];
}

function deterministicThemes(reviews) {
  const phrases = ["long wait", "rude staff", "great service", "price changed", "no-show"];
  return phrases.slice(0, 5).map((phrase, i) => ({
    phrase,
    count: reviews.filter((r) => r.text?.toLowerCase().includes(phrase.split(" ")[0])).length || i + 1,
    polarity: phrase.includes("great") ? 0.6 : -0.4,
    velocity_w_w: 0.1 * (i + 1),
    review_ids: reviews.slice(i, i + 2).map((r) => r.id),
    sources: ["Google", "Yelp"],
  }));
}

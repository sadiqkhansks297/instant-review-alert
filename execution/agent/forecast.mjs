/**
 * Deterministic rolling regression + EMA — numbers only, no LLM.
 */

function linearSlope(points) {
  const n = points.length;
  if (n < 2) return 0;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += points[i];
    sumXY += i * points[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return 0;
  return (n * sumXY - sumX * sumY) / denom;
}

function ema(values, alpha = 0.3) {
  if (!values.length) return 0;
  let e = values[0];
  for (let i = 1; i < values.length; i++) {
    e = alpha * values[i] + (1 - alpha) * e;
  }
  return e;
}

export function forecastRating(reviews, horizonDays = 7) {
  const sorted = [...reviews].sort((a, b) => new Date(a.scraped_at) - new Date(b.scraped_at));
  const stars = sorted.map((r) => r.stars);
  if (stars.length < 3) {
    return { predicted_avg: null, slope: 0, confidence: 0, evidence: "low" };
  }

  const slope = linearSlope(stars);
  const current = ema(stars.slice(-14), 0.35);
  const predicted = Math.max(1, Math.min(5, current + slope * horizonDays * 0.15));
  const variance = stars.reduce((s, v) => s + (v - current) ** 2, 0) / stars.length;
  const confidence = Math.min(0.95, Math.max(0.35, 1 - variance / 4));

  return {
    predicted_avg: Math.round(predicted * 100) / 100,
    current_avg: Math.round(current * 100) / 100,
    slope_per_tick: Math.round(slope * 1000) / 1000,
    horizon_days: horizonDays,
    confidence: Math.round(confidence * 100) / 100,
    evidence: stars.length >= 10 ? "ok" : "low",
  };
}

export function forecastThemeVelocity(themeHistory, phrase) {
  const rows = themeHistory.filter((t) => t.phrase === phrase).sort((a, b) => new Date(a.ts) - new Date(b.ts));
  const counts = rows.map((r) => r.mention_count ?? r.count ?? 1);
  if (counts.length < 2) return { velocity_w_w: 0, predicted_count: counts[0] ?? 0 };
  const slope = linearSlope(counts);
  const last = counts[counts.length - 1];
  return {
    velocity_w_w: Math.round(slope * 100) / 100,
    predicted_count: Math.max(0, Math.round(last + slope * 7)),
  };
}

const HOUR = 3600000;

function withinHours(reviews, hours) {
  const cutoff = Date.now() - hours * HOUR;
  return reviews.filter((r) => new Date(r.scraped_at).getTime() >= cutoff);
}

function streakNegativeNewest(reviews) {
  const newestFirst = [...reviews].sort((a, b) => new Date(b.scraped_at) - new Date(a.scraped_at));
  let count = 0;
  for (const r of newestFirst) {
    if (r.stars <= 2) count++;
    else break;
  }
  return count;
}

/** Short-window negative rate — feeds `anomaly` cards when acute. */
export function forecastCrisisPressure(reviews, predictive = {}) {
  const last24h = withinHours(reviews, 24);
  const pct =
    predictive.crisis_pressure_24h_pct ??
    (last24h.length
      ? Math.round((last24h.filter((r) => r.stars <= 2).length / last24h.length) * 100)
      : 0);
  const sample = last24h.length;
  const trigger = sample >= 2 && pct >= 50;
  const confidence = trigger
    ? Math.min(0.92, Math.max(0.42, 0.4 + pct / 200 + Math.min(sample, 5) * 0.04))
    : 0;

  return {
    kind: "anomaly",
    signal: "crisis_pressure_24h",
    value: {
      crisis_pressure_24h_pct: pct,
      reviews_last_24h: sample,
      negative_last_24h: last24h.filter((r) => r.stars <= 2).length,
    },
    trigger,
    confidence: Math.round(confidence * 100) / 100,
    horizon_days: 7,
    evidence: sample >= 2 ? "ok" : "low",
  };
}

/** Consecutive negatives from newest review — feeds `rating_dip` cards when momentum flips. */
export function forecastNegativeStreak(reviews, predictive = {}) {
  const streak = predictive.streak_negative_newest ?? streakNegativeNewest(reviews);
  const trigger = streak >= 2;
  const confidence = trigger
    ? Math.min(0.9, Math.max(0.45, 0.48 + streak * 0.1))
    : 0;

  const newestFirst = [...reviews].sort((a, b) => new Date(b.scraped_at) - new Date(a.scraped_at));
  const streakReviews = newestFirst.filter((r) => r.stars <= 2).slice(0, streak);

  return {
    kind: "rating_dip",
    signal: "negative_streak_newest",
    value: {
      streak_negative_newest: streak,
      evidence_ids: streakReviews.map((r) => r.id),
    },
    trigger,
    confidence: Math.round(confidence * 100) / 100,
    horizon_days: 7,
    evidence: streakReviews.length >= 2 ? "ok" : "low",
  };
}

export function buildNumericForecasts(reviews, memory, horizonDays = 7, predictive = {}) {
  const rating = forecastRating(reviews, horizonDays);
  const negRate = reviews.filter((r) => r.stars <= 2).length / Math.max(1, reviews.length);
  const volumePerDay = reviews.length / Math.max(1, memory?.baseline?.velocity_per_day || reviews.length / 30);
  const crisis = forecastCrisisPressure(reviews, predictive);
  const streak = forecastNegativeStreak(reviews, predictive);

  return {
    rating_dip: {
      kind: "rating_dip",
      value: rating,
      trigger:
        rating.slope_per_tick < -0.05 && rating.predicted_avg < (memory?.baseline?.avg_stars_30d ?? 4),
    },
    topic_surge: {
      kind: "topic_surge",
      value: { neg_rate: negRate, volume_per_day: volumePerDay },
      trigger: negRate > 0.25,
    },
    volume_spike: {
      kind: "volume_spike",
      value: { reviews_per_day: volumePerDay },
      trigger: volumePerDay > (memory?.baseline?.velocity_per_day ?? 0) * 1.5,
    },
    crisis_pressure: crisis,
    negative_streak: streak,
  };
}

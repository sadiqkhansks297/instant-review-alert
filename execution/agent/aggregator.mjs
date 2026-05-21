/**
 * Builds 100+ deterministic metrics from reviews — re-derivable from the `reviews` table alone.
 * All math is pure JS. No LLM, no I/O.
 *
 * Groupings (per CLAUDE.md): volume · sentiment · themes · operational · competitive · predictive · reviewer · response
 */

const DAY = 86400000;
const HOUR = 3600000;
const NEG_WORDS = /(rude|wait|slow|expensive|overpriced|cancel|refund|never|broken|terrible|awful|worst|disappoint|hate|scam|fake|liar|unprofessional|dirty|cold|late|missing)/i;
const POS_WORDS = /(great|excellent|amazing|love|best|fast|friendly|clean|helpful|perfect|recommend|fantastic|wonderful|awesome|delight|thank)/i;
const COMPETITOR_RE = /(competitor|vs |other place|across the street|down the street|next door|prefer)/i;
const PRICE_RE = /(price|priced|charge|charged|quote|quoted|cost|expensive|cheap|affordable|overpriced|bill|fee)/i;
const STAFF_RE = /(staff|employee|manager|owner|cashier|server|waiter|technician|rep|attendant|crew)/i;

function avg(nums) {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
}

function median(nums) {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function mode(nums) {
  if (!nums.length) return 0;
  const counts = new Map();
  for (const n of nums) counts.set(n, (counts.get(n) ?? 0) + 1);
  let best = nums[0];
  let bestCount = 0;
  for (const [k, v] of counts) if (v > bestCount) (best = k), (bestCount = v);
  return best;
}

function stddev(nums) {
  if (nums.length < 2) return 0;
  const m = avg(nums);
  return Math.sqrt(avg(nums.map((n) => (n - m) ** 2)));
}

function r2(x) {
  return Math.round(x * 100) / 100;
}

function groupBy(arr, keyFn) {
  const m = new Map();
  for (const x of arr) {
    const k = keyFn(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return m;
}

function ageMs(review) {
  return Date.now() - new Date(review.scraped_at).getTime();
}

function withinDays(reviews, days) {
  return reviews.filter((r) => ageMs(r) < days * DAY);
}

function withinHours(reviews, hours) {
  return reviews.filter((r) => ageMs(r) < hours * HOUR);
}

function wordCount(text) {
  if (!text) return 0;
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function reviewerKey(r) {
  return (r.reviewer_name ?? r.reviewer ?? "").trim().toLowerCase() || "__anonymous__";
}

function gapDays(sortedAsc) {
  if (sortedAsc.length < 2) return { max: 0, avg: 0 };
  const gaps = [];
  for (let i = 1; i < sortedAsc.length; i++) {
    gaps.push((new Date(sortedAsc[i].scraped_at) - new Date(sortedAsc[i - 1].scraped_at)) / DAY);
  }
  return { max: r2(Math.max(...gaps)), avg: r2(avg(gaps)) };
}

function streakFromNewest(reviewsNewestFirst, predicate) {
  let count = 0;
  for (const r of reviewsNewestFirst) {
    if (predicate(r)) count++;
    else break;
  }
  return count;
}

export function aggregateMetrics(reviews, themes = [], memory = {}) {
  const n = reviews.length;
  const stars = reviews.map((r) => r.stars).filter((s) => Number.isFinite(s));
  const avgStars = avg(stars);
  const variance = stars.length ? avg(stars.map((s) => (s - avgStars) ** 2)) : 0;
  const std = Math.sqrt(variance);

  const neg = reviews.filter((r) => r.stars <= 2);
  const pos = reviews.filter((r) => r.stars >= 4);
  const neu = reviews.filter((r) => r.stars === 3);
  const oneStar = reviews.filter((r) => r.stars === 1);

  const bySource = groupBy(reviews, (r) => r.source);
  const sourceMix = {};
  for (const [src, rows] of bySource) sourceMix[src] = Math.round((rows.length / Math.max(1, n)) * 100);
  const sourceAvgs = [...bySource.entries()].map(([src, rows]) => [src, avg(rows.map((r) => r.stars))]);
  const sortedByStarAsc = [...sourceAvgs].sort((a, b) => a[1] - b[1]);
  const topSource = [...bySource.entries()].sort((a, b) => b[1].length - a[1].length)[0];

  const newestFirst = [...reviews].sort((a, b) => new Date(b.scraped_at) - new Date(a.scraped_at));
  const oldestFirst = [...reviews].sort((a, b) => new Date(a.scraped_at) - new Date(b.scraped_at));
  const last24h = withinHours(reviews, 24);
  const last7 = withinDays(reviews, 7);
  const last30 = withinDays(reviews, 30);
  const last90 = withinDays(reviews, 90);
  const prev30 = reviews.filter((r) => ageMs(r) >= 30 * DAY && ageMs(r) < 60 * DAY);
  const todayStart = new Date();
  todayStart.setUTCHours(0, 0, 0, 0);
  const today = reviews.filter((r) => new Date(r.scraped_at).getTime() >= todayStart.getTime());

  const gaps = gapDays(oldestFirst);
  const lengths = reviews.map((r) => (r.text ?? "").length);
  const wordCounts = reviews.map((r) => wordCount(r.text));

  const hourBuckets = new Array(24).fill(0);
  const dowBuckets = new Array(7).fill(0);
  for (const r of reviews) {
    const d = new Date(r.scraped_at);
    hourBuckets[d.getUTCHours()]++;
    dowBuckets[d.getUTCDay()]++;
  }
  const peakHour = hourBuckets.indexOf(Math.max(...hourBuckets));
  const peakDow = dowBuckets.indexOf(Math.max(...dowBuckets));
  const nightCount = reviews.filter((r) => {
    const h = new Date(r.scraped_at).getUTCHours();
    return h >= 22 || h < 6;
  }).length;
  const weekendCount = reviews.filter((r) => {
    const d = new Date(r.scraped_at).getUTCDay();
    return d === 0 || d === 6;
  }).length;

  const reviewerMap = groupBy(reviews, reviewerKey);
  const reviewerCounts = [...reviewerMap.entries()];
  const uniqueReviewers = reviewerCounts.filter(([k]) => k !== "__anonymous__").length;
  const anonymousCount = reviewerMap.get("__anonymous__")?.length ?? 0;
  const repeatReviewers = reviewerCounts.filter(([k, rows]) => k !== "__anonymous__" && rows.length > 1);
  const powerReviewers = reviewerCounts.filter(([k, rows]) => k !== "__anonymous__" && rows.length > 2);
  const topReviewer = reviewerCounts.filter(([k]) => k !== "__anonymous__").sort((a, b) => b[1].length - a[1].length)[0];
  const hhi = reviewerCounts.length
    ? reviewerCounts.reduce((s, [, rows]) => s + (rows.length / n) ** 2, 0)
    : 0;

  const positiveThemes = themes.filter((t) => (t.polarity ?? 0) > 0.1);
  const negativeThemes = themes.filter((t) => (t.polarity ?? 0) < -0.1);
  const neutralThemes = themes.filter((t) => Math.abs(t.polarity ?? 0) <= 0.1);
  const emergingThemes = themes.filter((t) => (t.velocity_w_w ?? 0) > 0.2);
  const decliningThemes = themes.filter((t) => (t.velocity_w_w ?? 0) < -0.2);
  const topNeg = [...negativeThemes].sort((a, b) => (b.count ?? 1) - (a.count ?? 1))[0]?.phrase ?? null;
  const topPos = [...positiveThemes].sort((a, b) => (b.count ?? 1) - (a.count ?? 1))[0]?.phrase ?? null;
  const themeCoverage = Math.min(
    100,
    Math.round(
      (themes.slice(0, 3).reduce((s, t) => s + (t.count ?? 1), 0) / Math.max(1, n)) * 100,
    ),
  );

  const competitorMentions = reviews.filter((r) => COMPETITOR_RE.test(r.text ?? "")).length;
  const priceMentions = reviews.filter((r) => PRICE_RE.test(r.text ?? "")).length;
  const staffMentions = reviews.filter((r) => STAFF_RE.test(r.text ?? "")).length;
  const priceNeg = reviews.filter((r) => PRICE_RE.test(r.text ?? "") && r.stars <= 2).length;
  const staffNeg = reviews.filter((r) => STAFF_RE.test(r.text ?? "") && r.stars <= 2).length;

  const baseline30 = memory?.baseline?.avg_stars_30d ?? avgStars;
  const baseline90 = memory?.baseline?.avg_stars_90d ?? avgStars;
  const avgStars7 = avg(last7.map((r) => r.stars));
  const avgStars30 = avg(last30.map((r) => r.stars));
  const avgStars90 = avg(last90.map((r) => r.stars));
  const declineVelocity = r2(avgStars30 - avgStars7);
  const baselineDrift = r2(avgStars - baseline30);

  const oneStarLegal = reviews.filter((r) => r.stars === 1 && NEG_WORDS.test(r.text ?? "")).length;
  const silentNegative = reviews.filter((r) => r.stars <= 2 && reviewerKey(r) === "__anonymous__").length;
  const fiveStarThanks = reviews.filter((r) => r.stars === 5).length;
  const twoStarWinback = reviews.filter((r) => r.stars === 2).length;

  const lastReviewMs = newestFirst[0] ? Date.now() - new Date(newestFirst[0].scraped_at).getTime() : null;
  const firstReviewMs = oldestFirst[0] ? Date.now() - new Date(oldestFirst[0].scraped_at).getTime() : null;

  const metrics = {
    volume: {
      review_count_total: n,
      reviews_last_24h: last24h.length,
      reviews_last_7d: last7.length,
      reviews_last_30d: last30.length,
      reviews_last_90d: last90.length,
      reviews_today_utc: today.length,
      reviews_prev_30d: prev30.length,
      velocity_per_day_7d: r2(last7.length / 7),
      velocity_per_day_30d: r2(last30.length / 30),
      velocity_per_day_90d: r2(last90.length / 90),
      velocity_change_7d_vs_30d: r2(last7.length / 7 - last30.length / 30),
      days_since_last_review: lastReviewMs == null ? null : Math.floor(lastReviewMs / DAY),
      hours_since_last_review: lastReviewMs == null ? null : Math.floor(lastReviewMs / HOUR),
      days_since_first_review: firstReviewMs == null ? null : Math.floor(firstReviewMs / DAY),
      review_gap_max_days: gaps.max,
      review_gap_avg_days: gaps.avg,
      source_mix_pct: sourceMix,
      source_count_active: bySource.size,
      new_vs_baseline_ratio: memory?.baseline?.review_count_total
        ? r2(n / memory.baseline.review_count_total)
        : 1,
    },
    sentiment: {
      avg_stars: r2(avgStars),
      avg_stars_7d: r2(avgStars7),
      avg_stars_30d: r2(avgStars30),
      avg_stars_90d: r2(avgStars90),
      median_stars: r2(median(stars)),
      mode_stars: mode(stars),
      star_variance: r2(variance),
      star_stddev: r2(std),
      sentiment_volatility_7d: r2(stddev(last7.map((r) => r.stars))),
      sentiment_volatility_30d: r2(stddev(last30.map((r) => r.stars))),
      polarity_score: r2((avgStars - 3) / 2),
      pct_1_star: Math.round((reviews.filter((r) => r.stars === 1).length / Math.max(1, n)) * 100),
      pct_2_star: Math.round((reviews.filter((r) => r.stars === 2).length / Math.max(1, n)) * 100),
      pct_3_star: Math.round((neu.length / Math.max(1, n)) * 100),
      pct_4_star: Math.round((reviews.filter((r) => r.stars === 4).length / Math.max(1, n)) * 100),
      pct_5_star: Math.round((reviews.filter((r) => r.stars === 5).length / Math.max(1, n)) * 100),
      pct_negative: Math.round((neg.length / Math.max(1, n)) * 100),
      pct_neutral: Math.round((neu.length / Math.max(1, n)) * 100),
      pct_positive: Math.round((pos.length / Math.max(1, n)) * 100),
      avg_review_length_chars: Math.round(avg(lengths)),
      avg_review_length_words: Math.round(avg(wordCounts)),
      neg_word_density_pct: Math.round(
        (reviews.filter((r) => NEG_WORDS.test(r.text ?? "")).length / Math.max(1, n)) * 100,
      ),
      pos_word_density_pct: Math.round(
        (reviews.filter((r) => POS_WORDS.test(r.text ?? "")).length / Math.max(1, n)) * 100,
      ),
    },
    themes: {
      top_phrases: themes.slice(0, 20).map((t) => ({
        phrase: t.phrase,
        count: t.count ?? t.mention_count ?? 1,
        polarity: t.polarity ?? 0,
        velocity_w_w: t.velocity_w_w ?? 0,
      })),
      theme_count: themes.length,
      positive_theme_count: positiveThemes.length,
      negative_theme_count: negativeThemes.length,
      neutral_theme_count: neutralThemes.length,
      emerging_count: emergingThemes.length,
      declining_count: decliningThemes.length,
      top_negative_phrase: topNeg,
      top_positive_phrase: topPos,
      avg_theme_velocity: r2(avg(themes.map((t) => t.velocity_w_w ?? 0))),
      avg_theme_polarity: r2(avg(themes.map((t) => t.polarity ?? 0))),
      theme_concentration_pct: themeCoverage,
    },
    operational: {
      worst_source: sortedByStarAsc[0]?.[0] ?? null,
      worst_source_avg_stars: r2(sortedByStarAsc[0]?.[1] ?? 0),
      best_source: sortedByStarAsc[sortedByStarAsc.length - 1]?.[0] ?? null,
      best_source_avg_stars: r2(sortedByStarAsc[sortedByStarAsc.length - 1]?.[1] ?? 0),
      source_avg_spread: r2((sortedByStarAsc.at(-1)?.[1] ?? 0) - (sortedByStarAsc[0]?.[1] ?? 0)),
      top_source: topSource?.[0] ?? null,
      top_source_share_pct: topSource ? Math.round((topSource[1].length / Math.max(1, n)) * 100) : 0,
      multi_source_presence: [...bySource.values()].filter((rows) => rows.length >= 3).length,
      peak_review_hour_utc: peakHour,
      peak_review_dow: peakDow,
      night_review_pct: Math.round((nightCount / Math.max(1, n)) * 100),
      weekend_review_pct: Math.round((weekendCount / Math.max(1, n)) * 100),
      weekday_review_pct: Math.round(((n - weekendCount) / Math.max(1, n)) * 100),
      reviews_per_dow: {
        sun: dowBuckets[0],
        mon: dowBuckets[1],
        tue: dowBuckets[2],
        wed: dowBuckets[3],
        thu: dowBuckets[4],
        fri: dowBuckets[5],
        sat: dowBuckets[6],
      },
      coverage_score_pct: Math.round((bySource.size / 8) * 100),
    },
    competitive: {
      competitor_mentions: competitorMentions,
      competitor_mention_pct: Math.round((competitorMentions / Math.max(1, n)) * 100),
      price_mentions: priceMentions,
      price_negative_count: priceNeg,
      price_negative_pct_of_price: priceMentions
        ? Math.round((priceNeg / priceMentions) * 100)
        : 0,
      staff_mentions: staffMentions,
      staff_negative_count: staffNeg,
      staff_negative_pct_of_staff: staffMentions
        ? Math.round((staffNeg / staffMentions) * 100)
        : 0,
    },
    predictive: {
      risk_score: Math.min(
        100,
        Math.max(0, Math.round((neg.length / Math.max(1, n)) * 100 + (3 - avgStars) * 15)),
      ),
      trajectory: avgStars7 >= baseline30 ? "stable" : "declining",
      decline_velocity_7d_vs_30d: declineVelocity,
      baseline_drift: baselineDrift,
      volatility_index: r2(std),
      streak_negative_newest: streakFromNewest(newestFirst, (r) => r.stars <= 2),
      streak_positive_newest: streakFromNewest(newestFirst, (r) => r.stars >= 4),
      crisis_pressure_24h_pct: last24h.length
        ? Math.round((last24h.filter((r) => r.stars <= 2).length / last24h.length) * 100)
        : 0,
      crisis_pressure_7d_pct: last7.length
        ? Math.round((last7.filter((r) => r.stars <= 2).length / last7.length) * 100)
        : 0,
      momentum_index: r2(avgStars7 - avgStars30),
      open_predictions_count: memory?.open_predictions?.length ?? 0,
      avg_stars_vs_baseline_30d: r2(avgStars - baseline30),
      avg_stars_vs_baseline_90d: r2(avgStars - baseline90),
    },
    reviewer: {
      unique_reviewers: uniqueReviewers,
      anonymous_count: anonymousCount,
      anonymous_pct: Math.round((anonymousCount / Math.max(1, n)) * 100),
      repeat_reviewer_count: repeatReviewers.length,
      repeat_reviewer_pct: Math.round(
        (repeatReviewers.reduce((s, [, rows]) => s + rows.length, 0) / Math.max(1, n)) * 100,
      ),
      power_reviewer_count: powerReviewers.length,
      avg_reviews_per_reviewer: r2(n / Math.max(1, uniqueReviewers || 1)),
      top_reviewer_name: topReviewer?.[0] ?? null,
      top_reviewer_volume: topReviewer?.[1]?.length ?? 0,
      short_reviewer_pct: Math.round(
        (reviews.filter((r) => wordCount(r.text) <= 10).length / Math.max(1, n)) * 100,
      ),
      detailed_reviewer_pct: Math.round(
        (reviews.filter((r) => (r.text?.length ?? 0) > 200).length / Math.max(1, n)) * 100,
      ),
      reviewer_diversity_score: r2(1 - hhi),
    },
    response: {
      urgent_queue_size: neg.length,
      dispute_queue_size: oneStar.length,
      one_star_legal_risk_count: oneStarLegal,
      silent_negative_count: silentNegative,
      two_star_winback_queue: twoStarWinback,
      five_star_thanks_queue: fiveStarThanks,
      reply_eligible_count: neg.length + fiveStarThanks,
      escalations_count: oneStarLegal + silentNegative,
      pct_requires_response: Math.round(((neg.length + fiveStarThanks) / Math.max(1, n)) * 100),
      anonymous_negative_pct: neg.length
        ? Math.round((silentNegative / neg.length) * 100)
        : 0,
    },
  };

  return { metrics, metric_count: countLeaves(metrics) };
}

function countLeaves(obj, n = 0) {
  if (Array.isArray(obj)) return n + 1;
  if (obj && typeof obj === "object") {
    for (const v of Object.values(obj)) n = countLeaves(v, n);
    return n;
  }
  return n + 1;
}

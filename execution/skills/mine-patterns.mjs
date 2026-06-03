/**
 * DeepSeek pattern mining — 3 buckets in parallel.
 */
import { callDeepSeek } from "../lib/deepseek.mjs";
import { validReviewIds } from "../agent/citation-guard.mjs";

const BUCKETS = {
  predictive_sentiment_trends: {
    title: "Predictive Sentiment Trends",
    goal: "Catch micro-shifts in customer text velocity, tone, and complaint language BEFORE they alter star ratings. Surface leading indicators from week-over-week deltas.",
    accent: "predictive",
  },
  emerging_positive_clusters: {
    title: "Emerging Positive Clusters",
    goal: "Identify operational wins driving best reviews that owners overlook — staff names, processes, time windows, product moments worth doubling down on.",
    accent: "positive",
  },
  emerging_negative_spikes: {
    title: "Emerging Negative Spikes",
    goal: "Pinpoint exact operational failure zones: specific days, staff bottlenecks, pricing deception, communication breakdowns, quality regression trajectories.",
    accent: "negative",
  },
};

function guardPatterns(patterns, validIds) {
  if (!Array.isArray(patterns)) return [];
  return patterns
    .filter((p) => {
      const ids = p?.evidence_ids ?? [];
      return ids.some((id) => validIds.has(String(id)));
    })
    .map((p) => ({
      id: p.id || `p_${Math.random().toString(36).slice(2, 9)}`,
      headline: String(p.headline || "").slice(0, 120),
      context: String(p.context || "").slice(0, 280),
      metric: String(p.metric || "").slice(0, 200),
      owner_takeaway: String(p.owner_takeaway || "").slice(0, 160),
      confidence: Math.max(0, Math.min(1, Number(p.confidence) || 0.5)),
      time_window: p.time_window || "30d",
      evidence_ids: (p.evidence_ids || []).filter((id) => validIds.has(String(id))),
    }));
}

function buildPrompt(bucketId, reviews, timelines) {
  const bucket = BUCKETS[bucketId];
  const sample = reviews.slice(0, 80).map((r) => ({
    id: r.id,
    source: r.source,
    stars: r.stars,
    text: r.text.slice(0, 220),
    scraped_at: r.scraped_at,
    month: r.month_bucket,
    week: r.week_bucket,
  }));

  const system = `You are an elite SMB review analytics engine. ${bucket.goal}
Rules:
- Output strict JSON only: { "patterns": [ ... ] }
- Generate 30-40 distinct patterns for this bucket (as many as evidence supports).
- Do NOT state the obvious (e.g. "rating is 1-5 stars", "some reviews are negative").
- Every pattern MUST include evidence_ids citing review id values from the input.
- Use short operational language an owner can act on today.
- headline ≤80 chars; context ≤200 chars; metric quantifies the observation; owner_takeaway is the implied action.`;

  const user = JSON.stringify({
    bucket: bucketId,
    review_count: reviews.length,
    weekly_summary: Object.fromEntries(
      Object.entries(timelines.weekly).map(([k, arr]) => [
        k,
        { count: arr.length, avg_stars: avg(arr), neg: arr.filter((r) => r.stars <= 2).length },
      ]),
    ),
    monthly_summary: Object.fromEntries(
      Object.entries(timelines.monthly).map(([k, arr]) => [
        k,
        { count: arr.length, avg_stars: avg(arr), neg: arr.filter((r) => r.stars <= 2).length },
      ]),
    ),
    reviews: sample,
  });

  return { system, user };
}

function avg(arr) {
  if (!arr.length) return 0;
  return Math.round((arr.reduce((s, r) => s + r.stars, 0) / arr.length) * 100) / 100;
}

const STOP = new Set([
  "the","and","for","with","this","that","they","their","have","has","had","was","were","are","you","your","our","but",
  "all","can","not","get","got","just","one","two","very","really","what","who","when","why","how","from","into","onto",
  "out","over","than","then","them","there","here","also","like","more","most","much","some","any","been","being","its",
  "service","review","reviews","place","time","good","great","nice","best","love","awesome","amazing","excellent","perfect",
  "would","could","should","will","because","about","after","before","took","take","made","make","came","come","went","said",
  "told","didnt","dont","ive","weve","theyre","im","its","theyll","one","two","three","four","five","star","stars",
]);

function topPhrases(reviews, { minLen = 2, maxLen = 3, top = 30 } = {}) {
  const counts = new Map();
  const owners = new Map();
  for (const r of reviews) {
    const tokens = r.text
      .toLowerCase()
      .replace(/[^a-z0-9\s'-]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !STOP.has(t));
    for (let n = minLen; n <= maxLen; n++) {
      for (let i = 0; i <= tokens.length - n; i++) {
        const window = tokens.slice(i, i + n);
        if (window.some((w) => STOP.has(w))) continue;
        const phrase = window.join(" ");
        counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
        const list = owners.get(phrase) ?? [];
        if (list.length < 8) list.push(r);
        owners.set(phrase, list);
      }
    }
  }
  return [...counts.entries()]
    .filter(([, c]) => c >= 2)
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map(([phrase, count]) => ({ phrase, count, reviews: owners.get(phrase) ?? [] }));
}

function avgStarsOf(rows) {
  if (!rows.length) return 0;
  return Math.round((rows.reduce((s, r) => s + r.stars, 0) / rows.length) * 100) / 100;
}

/** Deterministic fallback — phrase-based pattern generator that produces 10–30 per bucket. */
function deterministicPatterns(bucketId, reviews) {
  if (!reviews.length) return [];
  const patterns = [];
  const neg = reviews.filter((r) => r.stars <= 2);
  const pos = reviews.filter((r) => r.stars >= 4);
  const mk = (id, headline, context, metric, takeaway, confidence, ids, window = "30d") => ({
    id,
    headline: headline.slice(0, 120),
    context: context.slice(0, 280),
    metric: metric.slice(0, 200),
    owner_takeaway: takeaway.slice(0, 160),
    confidence,
    time_window: window,
    evidence_ids: ids.slice(0, 6),
  });

  if (bucketId === "emerging_positive_clusters") {
    for (const { phrase, count, reviews: rs } of topPhrases(pos, { top: 20 })) {
      const ids = rs.map((r) => r.id);
      patterns.push(
        mk(
          `det_pos_${phrase.replace(/\s+/g, "_")}`,
          `"${phrase}" praised in ${count} positive reviews`,
          `Customers repeatedly highlight "${phrase}" as a reason for high ratings. Average ${avgStarsOf(rs)}★ across these mentions.`,
          `${count} mentions across 4-5★ reviews`,
          `Showcase "${phrase}" in marketing and reinforce the team practices behind it.`,
          0.55 + Math.min(0.3, count * 0.02),
          ids,
          "all",
        ),
      );
    }
  }

  if (bucketId === "emerging_negative_spikes") {
    for (const { phrase, count, reviews: rs } of topPhrases(neg, { top: 20 })) {
      const ids = rs.map((r) => r.id);
      patterns.push(
        mk(
          `det_neg_${phrase.replace(/\s+/g, "_")}`,
          `"${phrase}" recurring in ${count} low-star reviews`,
          `Same complaint surfaces in multiple ≤2★ reviews — concrete operational gap to address. Avg ${avgStarsOf(rs)}★.`,
          `${count} negative mentions of "${phrase}"`,
          `Investigate the root cause behind "${phrase}" before next week and reply to affected reviewers.`,
          0.55 + Math.min(0.3, count * 0.03),
          ids,
          "30d",
        ),
      );
    }

    const byWeek = {};
    for (const r of neg) (byWeek[r.week_bucket] ??= []).push(r);
    const sortedWeeks = Object.entries(byWeek).sort((a, b) => b[1].length - a[1].length).slice(0, 3);
    for (const [week, rs] of sortedWeeks) {
      patterns.push(
        mk(
          `det_neg_wk_${week}`,
          `Negative spike in week ${week}`,
          `${rs.length} low-star reviews concentrated in this week — investigate staffing, supply, or weather window.`,
          `${rs.length} reviews ≤2★ in ${week}`,
          "Pull schedule / supply logs for that week; train or rotate staff on weak shifts.",
          0.6,
          rs.map((r) => r.id),
          "weekly",
        ),
      );
    }
  }

  if (bucketId === "predictive_sentiment_trends") {
    const recent = reviews.filter((r) => Date.now() - new Date(r.scraped_at).getTime() < 30 * 86400000);
    const older = reviews.filter((r) => Date.now() - new Date(r.scraped_at).getTime() >= 30 * 86400000);
    if (recent.length && older.length) {
      const rAvg = avg(recent);
      const oAvg = avg(older);
      const delta = rAvg - oAvg;
      patterns.push(
        mk(
          "det_rating_slope",
          delta < 0 ? "Recent sentiment trending down" : "Recent sentiment holding or improving",
          `30-day average ${rAvg}★ vs prior ${oAvg}★ — watch for public rating dip if negative language accelerates.`,
          `${delta >= 0 ? "+" : ""}${delta.toFixed(2)}★ vs prior period`,
          delta < 0 ? "Address top complaint themes before public rating drops." : "Maintain ops; monitor weekly.",
          0.55,
          recent.slice(0, 5).map((r) => r.id),
        ),
      );
    }

    for (const { phrase, count, reviews: rs } of topPhrases(reviews, { top: 12 })) {
      const negShare = rs.filter((r) => r.stars <= 2).length;
      const trend = negShare >= rs.length / 2 ? "negative" : "positive";
      patterns.push(
        mk(
          `det_pred_${phrase.replace(/\s+/g, "_")}`,
          `"${phrase}" is a leading ${trend} signal`,
          `"${phrase}" mentioned ${count} times; ${negShare} of these are ≤2★. Shifts in this phrase's volume will move ratings.`,
          `${count} mentions, ${negShare} negative`,
          trend === "negative"
            ? `Track "${phrase}" weekly; flag if mentions rise.`
            : `Reinforce "${phrase}" — early indicator of repeat business.`,
          0.5 + Math.min(0.3, count * 0.02),
          rs.map((r) => r.id),
        ),
      );
    }
  }

  return patterns;
}

function dedupePatterns(list) {
  const seen = new Set();
  const out = [];
  for (const p of list) {
    const key = (p.headline || "").toLowerCase().trim();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(p);
  }
  return out;
}

async function mineBucket(bucketId, reviews, timelines, validIds) {
  const { system, user } = buildPrompt(bucketId, reviews, timelines);
  const fallback = deterministicPatterns(bucketId, reviews);
  try {
    const { data } = await callDeepSeek(system, user, { maxTokens: 8000 });
    const llmPatterns = guardPatterns(data.patterns, validIds);
    const merged = dedupePatterns([...llmPatterns, ...fallback]).slice(0, 40);
    return {
      bucket: bucketId,
      patterns: merged,
      source: llmPatterns.length ? "deepseek+det" : "deterministic",
    };
  } catch (err) {
    return {
      bucket: bucketId,
      patterns: fallback,
      source: "deterministic",
      error: err.message,
    };
  }
}

export async function mineAllPatterns(reviews, timelines) {
  const validIds = validReviewIds(reviews);
  const bucketIds = Object.keys(BUCKETS);

  const results = await Promise.all(
    bucketIds.map((id) => mineBucket(id, reviews, timelines, validIds)),
  );

  const out = {
    predictive_sentiment_trends: [],
    emerging_positive_clusters: [],
    emerging_negative_spikes: [],
    pattern_count: 0,
    buckets_meta: results.map((r) => ({ bucket: r.bucket, count: r.patterns.length, source: r.source })),
  };

  for (const r of results) {
    out[r.bucket] = r.patterns;
    out.pattern_count += r.patterns.length;
  }

  return out;
}

export { BUCKETS };

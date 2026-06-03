import { stableId, clean } from "./scrapers/_base.mjs";

const EMOJI_RE = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu;
const HTML_RE = /<[^>]+>/g;

export function sanitizeReview(r, sourceUrl = "") {
  if (!r?.text) return null;
  let text = String(r.text)
    .replace(HTML_RE, " ")
    .replace(EMOJI_RE, "")
    .replace(/\s*Read more\s*$/i, "")
    .replace(/^\d+\s+(?:hours?|days?|weeks?|months?|years?)\s+ago\s*[—-]?\s*/i, "")
    .trim();
  text = clean(text);
  if (text.length < 15) return null;
  const stars = Math.max(1, Math.min(5, Math.round(Number(r.stars) || 0)));
  if (!stars) return null;

  const scraped = r.scraped_at ? new Date(r.scraped_at) : new Date();
  const iso = Number.isFinite(scraped.getTime()) ? scraped.toISOString() : new Date().toISOString();
  const d = new Date(iso);

  const weekStart = new Date(d);
  weekStart.setUTCDate(d.getUTCDate() - d.getUTCDay());
  const week_bucket = weekStart.toISOString().slice(0, 10);
  const month_bucket = iso.slice(0, 7);

  const source = r.source || "Web";
  return {
    id: r.id || stableId(source, text, r.reviewer_name ?? ""),
    source,
    stars,
    text: text.slice(0, 1500),
    reviewer_name: r.reviewer_name || null,
    scraped_at: iso,
    week_bucket,
    month_bucket,
    source_url: sourceUrl || r.source_url || null,
  };
}

export function groupByTimeline(reviews) {
  const weekly = {};
  const monthly = {};
  for (const r of reviews) {
    const w = r.week_bucket || "unknown";
    const m = r.month_bucket || "unknown";
    (weekly[w] ??= []).push(r);
    (monthly[m] ??= []).push(r);
  }
  return { weekly, monthly };
}

export function dedupeReviews(rows) {
  const seen = new Map();
  for (const r of rows) {
    if (r && !seen.has(r.id)) seen.set(r.id, r);
  }
  return [...seen.values()];
}

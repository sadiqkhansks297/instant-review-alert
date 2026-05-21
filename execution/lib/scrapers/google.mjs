/**
 * Google reviews via SERP — much more reliable than scraping Maps directly.
 *
 * Strategy (in order):
 *  1. Search "<biz> <zip> reviews" on google.com → parse the visible review carousel
 *     ("Reviews from the web") + knowledge-panel snippets.
 *  2. Parse JSON-LD <script type="application/ld+json"> Review/AggregateRating blocks.
 *  3. Fallback: try Maps place URL with render+super proxy.
 */
import { fetchHtml, fetchHtmlResilient, load, stableId, clean, toIso, looksBlocked } from "./_base.mjs";

const SOURCE = "Google";

function pushIfValid(out, { text, stars, reviewer, date }) {
  if (!text || text.length < 12) return;
  const s = Math.max(1, Math.min(5, Math.round(Number(stars) || 0)));
  if (!s) return;
  out.push({
    id: stableId(SOURCE, text, reviewer ?? ""),
    source: SOURCE,
    stars: s,
    text: text.slice(0, 1000),
    reviewer_name: reviewer || null,
    scraped_at: toIso(date),
  });
}

function parseSerpReviewCarousel(html) {
  const $ = load(html);
  const out = [];

  // Google often renders a review carousel like:
  // <g-review-stars aria-label="Rated 4.0 out of 5"></g-review-stars>
  //   <span>“great coffee but slow”</span>
  $('div[data-attrid*="reviews"], div[class*="review"], g-review-stars, div[jscontroller]').each((_, el) => {
    const node = $(el);
    const aria = node.find('[aria-label*="Rated"], [aria-label*="star"]').first().attr("aria-label") || "";
    const m = aria.match(/(\d(?:\.\d)?)/);
    const stars = m ? Math.round(parseFloat(m[1])) : null;
    const text = clean(node.find('span[class*="review"], span[lang], div[role="heading"] + div').first().text());
    const reviewer = clean(node.find('a[href*="contrib"], div[class*="author"], span[class*="author"]').first().text());
    if (text && stars) pushIfValid(out, { text, stars, reviewer });
  });

  // Snippet blocks: "Rated 5 out of 5" near review text in SERP HTML.
  const body = html ?? "";
  const re = /Rated\s*(\d(?:\.\d)?)\s*out of\s*5[^<]{0,80}?[>\s]+([^<]{30,400})/gi;
  let m;
  while ((m = re.exec(body)) !== null) {
    const text = clean(m[2].replace(/&[^;]+;/g, " "));
    if (text.length > 25) pushIfValid(out, { text, stars: parseFloat(m[1]) });
  }

  return out;
}

function parseJsonLdReviews(html) {
  const $ = load(html);
  const out = [];

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).contents().text();
    if (!raw) return;
    let json;
    try {
      json = JSON.parse(raw);
    } catch {
      return;
    }
    const nodes = Array.isArray(json) ? json : [json];
    for (const node of nodes) {
      const reviews = []
        .concat(node?.review ?? [])
        .concat(node?.reviews ?? [])
        .concat(node?.["@graph"]?.flatMap?.((g) => g?.review ?? []) ?? []);
      for (const r of reviews) {
        const stars = r?.reviewRating?.ratingValue ?? r?.rating?.ratingValue;
        const text = r?.reviewBody ?? r?.description;
        const reviewer = r?.author?.name ?? r?.author;
        const date = r?.datePublished ?? r?.dateCreated;
        if (text && stars) pushIfValid(out, { text, stars, reviewer, date });
      }
    }
  });

  return out;
}

async function searchSerp(businessName, zip) {
  const q = encodeURIComponent(`${businessName} ${zip} reviews`);
  const url = `https://www.google.com/search?q=${q}&num=20&hl=en&gl=us`;
  return fetchHtml(url, { geoCode: "us" });
}

export async function scrapeGoogle(businessName, zip) {
  const out = [];

  // 1. SERP page (cheap, no render).
  try {
    const html = await searchSerp(businessName, zip);
    if (!looksBlocked(html)) {
      out.push(...parseSerpReviewCarousel(html), ...parseJsonLdReviews(html));
    }
  } catch {
    /* ignore */
  }

  // 2. Try Google Maps place if SERP didn't yield enough.
  if (out.length < 5) {
    try {
      const mapsSearch = `https://www.google.com/maps/search/${encodeURIComponent(`${businessName} ${zip}`)}`;
      const html = await fetchHtmlResilient(mapsSearch, { render: true, super: true, timeoutMs: 90000 });
      out.push(...parseSerpReviewCarousel(html), ...parseJsonLdReviews(html));
    } catch {
      /* ignore */
    }
  }

  // Dedupe by id
  const seen = new Map();
  for (const r of out) if (!seen.has(r.id)) seen.set(r.id, r);
  return [...seen.values()];
}

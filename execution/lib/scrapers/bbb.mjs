/**
 * BBB (Better Business Bureau) reviews. JS-rendered list, JSON-LD review nodes available.
 */
import { fetchHtmlResilient, load, stableId, clean, toIso, discoverViaGoogle, looksBlocked } from "./_base.mjs";

const SOURCE = "BBB";

async function findProfile(businessName, zip) {
  const queries = [
    `${businessName} ${zip}`,
    `${businessName} reviews`,
    `${businessName}`,
  ];
  for (const q of queries) {
    try {
      const urls = await discoverViaGoogle(q, "site:bbb.org");
      const profile =
        urls.find((u) => /bbb\.org\/us\/[^/]+\/[^/]+\/[^/]+\/[^/]+\/[0-9]+/i.test(u)) ||
        urls.find((u) => /bbb\.org\/us\/[a-z-]+\/[a-z-]+\/[a-z-]+\/(?:profile|business-reviews)\//i.test(u)) ||
        urls.find((u) => /bbb\.org\/[a-z-]+\/[a-z-]+\/[a-z-]+\/[a-z-]+\/(?:profile|business-reviews)\//i.test(u));
      if (profile) {
        const m = profile.match(/(https?:\/\/[^/]*bbb\.org\/[^?#]+)/i);
        if (m?.[1]) return m[1].replace(/\/?$/, "");
      }
    } catch {
      /* try next */
    }
  }
  return null;
}

function parseDomReviews(html) {
  const $ = load(html);
  const out = [];

  $('div[itemprop="review"], div[class*="ReviewItem"], div[class*="customer-review"], li[class*="review"]').each((_, el) => {
    const node = $(el);
    const text = clean(node.find('div[itemprop="reviewBody"], p, span[class*="review-body"]').first().text());
    const reviewer = clean(node.find('span[itemprop="author"], div[class*="author"]').first().text());
    const ratingTxt =
      node.find('meta[itemprop="ratingValue"]').attr("content") ||
      node.find('span[aria-label*="star"], div[aria-label*="star"]').first().attr("aria-label") ||
      "";
    const m = String(ratingTxt).match(/(\d(?:\.\d)?)/);
    const stars = m ? Math.max(1, Math.min(5, Math.round(parseFloat(m[1])))) : null;
    const dateTxt = clean(
      node.find('time, span[itemprop="datePublished"]').first().attr("datetime") ||
        node.find("time").first().text(),
    );
    if (text && text.length > 10 && stars) {
      out.push({
        id: stableId(SOURCE, text, reviewer),
        source: SOURCE,
        stars,
        text: text.slice(0, 1000),
        reviewer_name: reviewer || null,
        scraped_at: toIso(dateTxt),
      });
    }
  });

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
      const reviews = [].concat(node?.review ?? []).concat(node?.reviews ?? []);
      for (const r of reviews) {
        const stars = r?.reviewRating?.ratingValue ?? r?.rating?.ratingValue;
        const text = r?.reviewBody ?? r?.description;
        const reviewer = r?.author?.name ?? r?.author;
        if (text && stars) {
          const n = Math.max(1, Math.min(5, Math.round(Number(stars))));
          out.push({
            id: stableId(SOURCE, text, reviewer ?? ""),
            source: SOURCE,
            stars: n,
            text: String(text).slice(0, 1000),
            reviewer_name: reviewer ?? null,
            scraped_at: toIso(r?.datePublished),
          });
        }
      }
    }
  });
  return out;
}

export async function scrapeBBB(businessName, zip, { maxPages = 3 } = {}) {
  let profile = await findProfile(businessName, zip);
  if (!profile) return [];
  profile = profile.split("#")[0];
  const base = /customer-reviews|business-reviews/.test(profile)
    ? profile
    : profile.replace(/\/?$/, "") + "/customer-reviews";
  const all = [];

  for (let page = 1; page <= maxPages; page++) {
    const url = page === 1 ? base : `${base}?page=${page}`;
    try {
      const html = await fetchHtmlResilient(url, { render: true, timeoutMs: 90000 });
      const rows = [...parseDomReviews(html), ...parseJsonLdReviews(html)];
      if (!rows.length) {
        if (looksBlocked(html)) break;
        break;
      }
      all.push(...rows);
      if (rows.length < 3) break;
    } catch {
      break;
    }
  }

  const seen = new Map();
  for (const r of all) if (!seen.has(r.id)) seen.set(r.id, r);
  return [...seen.values()];
}

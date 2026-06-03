/**
 * Yelp scraper — Cloudflare-heavy. Strategy:
 *  1. Discover biz URL via Google ("<name> site:yelp.com/biz").
 *  2. Always use render + super (Yelp blocks plain fetches).
 *  3. Parse DOM cards; if zero, fall back to JSON-LD review nodes embedded in the page.
 */
import { fetchHtmlResilient, load, stableId, clean, toIso, discoverViaGoogle, looksBlocked } from "./_base.mjs";

const SOURCE = "Yelp";

function slugify(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");
}

async function findBizUrl(businessName) {
  const queries = [
    `${businessName} reviews`,
    `"${businessName}"`,
    `${businessName}`,
  ];
  for (const q of queries) {
    try {
      const urls = await discoverViaGoogle(q, "site:yelp.com/biz");
      const candidates = urls
        .map((u) => {
          const m = u.match(/(https?:\/\/(?:www\.|m\.)?yelp\.com\/biz\/[a-z0-9-]+)/i);
          return m?.[1]?.replace("m.yelp.com", "www.yelp.com") ?? null;
        })
        .filter(Boolean);
      const slug = slugify(businessName);
      const best =
        candidates.find((u) => u.toLowerCase().includes(slug)) ||
        candidates.find((u) => slug && u.includes(slug.replace(/-/g, ""))) ||
        candidates[0];
      if (best) return best;
    } catch {
      /* try next */
    }
  }
  // Last-ditch direct guess (works for chains)
  const slug = slugify(businessName);
  if (slug) return `https://www.yelp.com/biz/${slug}`;
  return null;
}

function parseDomReviews(html) {
  const $ = load(html);
  const out = [];

  $('li[class*="review"], div[class*="review"][data-review-id], section[aria-label*="Recommended"] li, ul li[class*="margin-b3"], [data-testid="reviews"] li').each((_, el) => {
    const node = $(el);
    const text = clean(
      node.find('p[class*="comment"], p[lang], span[lang], p[class*="raw"], span[class*="raw"]').first().text(),
    );
    const reviewer = clean(node.find('a[href*="/user_details"], a[href*="/user/"]').first().text());
    const ratingAttr =
      node.find('div[aria-label$="star rating"], div[role="img"][aria-label*="star"], span[aria-label*="star"]').first().attr("aria-label") ||
      node.find('img[alt*="star"]').attr("alt") ||
      "";
    const m = ratingAttr.match(/([1-5](?:\.\d)?)\s*star/i);
    const stars = m ? Math.max(1, Math.min(5, Math.round(parseFloat(m[1])))) : null;
    const date = clean(node.find('span[class*="date"], p[class*="date"], time').first().text());
    if (text && text.length > 10 && stars) {
      out.push({
        id: stableId(SOURCE, text, reviewer),
        source: SOURCE,
        stars,
        text: text.slice(0, 1000),
        reviewer_name: reviewer || null,
        scraped_at: toIso(date),
      });
    }
  });

  // Yelp sometimes embeds review blobs in inline JSON
  if (!out.length) {
    const re = /"rating":(\d),"[^"]*":"([^"]{25,500})"/g;
    let m;
    while ((m = re.exec(html)) !== null) {
      const stars = parseInt(m[1], 10);
      const text = m[2].replace(/\\u[\da-f]{4}/gi, " ").replace(/\\n/g, " ");
      if (stars >= 1 && stars <= 5 && text.length > 20) {
        out.push({
          id: stableId(SOURCE, text),
          source: SOURCE,
          stars,
          text: clean(text).slice(0, 1000),
          reviewer_name: null,
          scraped_at: new Date().toISOString(),
        });
      }
    }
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
      const reviews = [].concat(node?.review ?? []).concat(node?.reviews ?? []);
      for (const r of reviews) {
        const stars = r?.reviewRating?.ratingValue ?? r?.rating?.ratingValue;
        const text = r?.description ?? r?.reviewBody;
        const reviewer = r?.author?.name ?? r?.author;
        const date = r?.datePublished;
        if (text && stars) {
          const n = Math.max(1, Math.min(5, Math.round(Number(stars))));
          out.push({
            id: stableId(SOURCE, text, reviewer ?? ""),
            source: SOURCE,
            stars: n,
            text: String(text).slice(0, 1000),
            reviewer_name: reviewer ?? null,
            scraped_at: toIso(date),
          });
        }
      }
    }
  });

  return out;
}

async function paginateYelp(biz, { maxPages = 5 } = {}) {
  if (!biz || !/yelp\.com\/biz\//i.test(biz)) return [];
  const all = [];

  for (let page = 0; page < maxPages; page++) {
    const url = page === 0 ? biz : `${biz}?start=${page * 10}`;
    try {
      const html = await fetchHtmlResilient(url, { render: true, super: true, timeoutMs: 90000 });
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

export async function scrapeYelpByUrl(inputUrl, opts = {}) {
  const biz = String(inputUrl).replace("m.yelp.com", "www.yelp.com").split("#")[0].split("?")[0];
  return paginateYelp(biz, { maxPages: opts.maxPages ?? 6 });
}

export async function scrapeYelp(businessName, { maxPages = 5 } = {}) {
  const biz = await findBizUrl(businessName);
  return paginateYelp(biz, { maxPages });
}

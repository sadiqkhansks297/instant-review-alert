/**
 * Tripadvisor reviews — uses data-automation="reviewCard" (2025 DOM).
 */
import { fetchHtmlResilient, load, stableId, clean, toIso, discoverViaGoogle, looksBlocked } from "./_base.mjs";

const SOURCE = "Tripadvisor";

async function findReviewUrl(businessName) {
  const queries = [`${businessName} reviews`, `"${businessName}"`, `${businessName}`];
  for (const q of queries) {
    try {
      const urls = await discoverViaGoogle(q, "site:tripadvisor.com");
      const match = urls.find((u) =>
        /tripadvisor\.[^/]+\/(?:Restaurant|Hotel|Attraction)_Review-[^/?#]+/i.test(u),
      );
      if (match) {
        const m = match.match(
          /(https?:\/\/[^/]*tripadvisor\.[^/]+\/(?:Restaurant|Hotel|Attraction)_Review-[^/?#]+)/i,
        );
        if (m?.[1]) return m[1].split("#")[0];
      }
    } catch {
      /* try next */
    }
  }
  return null;
}

function starsFromCardText(text) {
  const m = text.match(/(\d)\s*of\s*5/i);
  return m ? parseInt(m[1], 10) : null;
}

function parseDomReviews(html) {
  const $ = load(html);
  const out = [];

  $('div[data-automation="reviewCard"], div[data-test-target*="review-card"]').each((_, el) => {
    const node = $(el);
    const text = clean(node.find('[data-test-target="review-body"], span[data-test-target="review-body"]').first().text());
    const reviewer = clean(node.find('a[href*="/Profile/"]').first().text());
    const cardText = node.text();
    const stars = starsFromCardText(cardText);
    const date = clean(node.find('span[class*="ratingDate"], div[class*="date"]').first().attr("title") || "");
    if (text && text.length > 15 && stars) {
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

  return out;
}

function parseJsonLdReviews(html) {
  const $ = load(html);
  const out = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).contents().text();
    if (!raw || !raw.includes("review")) return;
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
            id: stableId(SOURCE, String(text), reviewer ?? ""),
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

async function paginateTripadvisor(base, { maxPages = 3 } = {}) {
  if (!base || !/tripadvisor\./i.test(base)) return [];
  const all = [];

  for (let page = 0; page < maxPages; page++) {
    const url =
      page === 0
        ? base
        : base.replace(/(Reviews)-(.+)\.html$/i, `$1-or${page * 10}-$2.html`);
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

export async function scrapeTripadvisorByUrl(inputUrl, opts = {}) {
  const base = String(inputUrl).split("#")[0].split("?")[0];
  return paginateTripadvisor(base, { maxPages: opts.maxPages ?? 8 });
}

export async function scrapeTripadvisor(businessName, { maxPages = 3 } = {}) {
  const base = await findReviewUrl(businessName);
  return paginateTripadvisor(base, { maxPages });
}

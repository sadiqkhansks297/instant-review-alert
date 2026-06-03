import { fetchHtmlResilient, load, stableId, clean, toIso, discoverViaGoogle, looksBlocked } from "./_base.mjs";

const SOURCE = "Trustpilot";

function slugify(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9\s.-]/g, "")
    .trim()
    .replace(/\s+/g, "");
}

function relevanceOk(url, businessName) {
  const slug = slugify(businessName);
  if (!slug) return true;
  const tail = url.toLowerCase().split("/review/")[1] ?? "";
  // accept if slug appears in the domain segment of the URL (e.g. starbucks.com, starbucks.uk)
  return tail.includes(slug);
}

async function findReviewBase(businessName) {
  const slug = slugify(businessName);
  // Try direct guesses first (works for big brands)
  const directGuesses = [
    `https://www.trustpilot.com/review/www.${slug}.com`,
    `https://www.trustpilot.com/review/${slug}.com`,
    `https://www.trustpilot.com/review/${slug}.co.uk`,
  ];
  for (const url of directGuesses) {
    try {
      const html = await fetchHtmlResilient(url, { timeoutMs: 60000 });
      // Accept if review markers are present, regardless of block heuristic
      if (/data-service-review|typography_body|TrustScore/i.test(html)) {
        return url;
      }
    } catch {
      /* skip */
    }
  }

  const queries = [
    `${businessName} reviews`,
    `"${businessName}"`,
    `${businessName}`,
  ];
  for (const q of queries) {
    try {
      const urls = await discoverViaGoogle(q, "site:trustpilot.com/review");
      const candidates = urls
        .map((u) => {
          const m = u.match(/(https?:\/\/[^/]*trustpilot\.com\/review\/[^/?#]+)/i);
          return m?.[1] ?? null;
        })
        .filter(Boolean);
      const relevant = candidates.find((u) => relevanceOk(u, businessName));
      if (relevant) return relevant;
    } catch {
      /* try next query */
    }
  }
  return null;
}

function parseReviewsPage(html) {
  const $ = load(html);
  const out = [];

  $('section[class*="review"], article[data-service-review-card-paper], div[data-service-review-card-paper]').each((_, el) => {
    const node = $(el);
    const text = clean(node.find('p[data-service-review-text-typography], p[class*="typography_body"]').first().text());
    const reviewer = clean(node.find('span[data-consumer-name-typography], a[name="consumer-profile"] span').first().text());
    const ratingAttr = node.find('div[data-service-review-rating], div[class*="star-rating"]').first().attr("alt")
      || node.find('img[alt*="star"]').attr("alt")
      || node.find('div[class*="star-rating"]').first().attr("aria-label");
    let stars = null;
    if (ratingAttr) {
      const m = ratingAttr.match(/([1-5])/);
      if (m) stars = parseInt(m[1], 10);
    }
    const dateAttr = node.find('time').first().attr('datetime');
    if (text && text.length > 10 && stars) {
      out.push({
        id: stableId(SOURCE, text, reviewer),
        source: SOURCE,
        stars,
        text: text.slice(0, 1000),
        reviewer_name: reviewer || null,
        scraped_at: toIso(dateAttr),
      });
    }
  });

  return out;
}

async function paginateTrustpilot(base, { maxPages = 5 } = {}) {
  if (!base || !/trustpilot\.com\/review\//i.test(base)) return [];
  const all = [];
  for (let page = 1; page <= maxPages; page++) {
    const url = page === 1 ? base : `${base}?page=${page}`;
    try {
      const html = await fetchHtmlResilient(url, { timeoutMs: 75000 });
      const rows = parseReviewsPage(html);
      if (!rows.length) {
        if (looksBlocked(html)) break;
        break;
      }
      all.push(...rows);
      if (rows.length < 5) break;
    } catch {
      break;
    }
  }
  return all;
}

export async function scrapeTrustpilotByUrl(inputUrl, opts = {}) {
  const base = String(inputUrl).split("#")[0].split("?")[0];
  return paginateTrustpilot(base, { maxPages: opts.maxPages ?? 10 });
}

export async function scrapeTrustpilot(businessName, { maxPages = 5 } = {}) {
  const base = await findReviewBase(businessName);
  return paginateTrustpilot(base, { maxPages });
}

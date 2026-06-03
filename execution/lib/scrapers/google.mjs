/**
 * Google SERP review harvester.
 *
 * The Hobby plan on scrape.do does not include `playWithBrowser`, so we cannot
 * scroll Google Maps to load native review cards. Instead we exploit the fact
 * that Google indexes review content from Yelp, Tripadvisor, OpenTable, BBB,
 * Reddit, Facebook, etc. and surfaces excerpts directly in SERP results.
 *
 * For each business we:
 *  1. Run several query variants (`<biz> reviews`, `"<biz>" complaints`,
 *     `site:yelp.com <biz>`, etc.).
 *  2. Walk every organic result block in each rendered SERP.
 *  3. Pull review-shaped excerpts (those ending in "Read more" or containing
 *     first-person + opinion language) from `div.kb0PBd` containers.
 *  4. Attribute each excerpt to the source domain of its parent link
 *     (yelp.com → Yelp, tripadvisor.com → Tripadvisor, …) so the dashboard
 *     breakdown stays honest.
 *  5. Dedupe by text hash across queries.
 *
 * This routinely yields 30–100+ snippets per business on Hobby-tier scrape.do.
 *
 * For direct Google Maps URLs we prefer scrape.do's Maps Reviews plugin
 * (`/plugin/google/maps/reviews`) which returns paginated native reviews (up to
 * hundreds per place) on the Hobby plan — then SERP harvest is the fallback.
 */
import {
  fetchHtmlResilient,
  load,
  stableId,
  clean,
  toIso,
  looksBlocked,
} from "./_base.mjs";
import { getEnv } from "../env.mjs";

const MAPS_REVIEWS_API = "https://api.scrape.do/plugin/google/maps/reviews";
const MAPS_SEARCH_API = "https://api.scrape.do/plugin/google/maps/search";
const MAPS_PLACE_API = "https://api.scrape.do/plugin/google/maps/place";

const DEFAULT_SOURCE = "Google";

const DOMAIN_TO_SOURCE = {
  "yelp.com": "Yelp",
  "m.yelp.com": "Yelp",
  "tripadvisor.com": "Tripadvisor",
  "tripadvisor.co.uk": "Tripadvisor",
  "opentable.com": "OpenTable",
  "trustpilot.com": "Trustpilot",
  "bbb.org": "BBB",
  "reddit.com": "Reddit",
  "facebook.com": "Facebook",
  "instagram.com": "Instagram",
  "google.com": "Google",
};

function domainToSource(hostname) {
  if (!hostname) return DEFAULT_SOURCE;
  const h = hostname.replace(/^www\./, "").toLowerCase();
  for (const [d, s] of Object.entries(DOMAIN_TO_SOURCE)) {
    if (h === d || h.endsWith(`.${d}`)) return s;
  }
  return DEFAULT_SOURCE;
}

/**
 * A snippet is a real review excerpt if it looks like personal opinion text.
 *
 * @param {string} text - The candidate snippet.
 * @param {object} [opts]
 * @param {string[]} [opts.relevanceTokens] - Distinctive lowercase tokens from the business name.
 * @param {boolean} [opts.contextRelevant] - True if the surrounding SERP block (title/URL) already references the business — in which case we skip the per-snippet relevance check.
 */
function looksLikeReviewExcerpt(text, { relevanceTokens, contextRelevant = false } = {}) {
  if (!text) return false;
  const t = text.trim();
  if (t.length < 40 || t.length > 600) return false;

  // Reject directory/aggregator/SEO noise outright.
  if (/\(\d+\s*reviews?\)/i.test(t)) return false;
  if (/\b(?:The|Top)\s+(?:\d{1,3}\s+)?(?:Best|Highest|Top|Rated)\b|\btop[- ]?rated\b|\bnear (?:me|you)\b/i.test(t)) {
    return false;
  }
  if (/Yelphttps:|Tripadvisor https:|Yelp\.com|tripadvisor\.com|opentable\.com/i.test(t)) return false;
  if (/\$\d+\s*to\s*\$\d+|Menu;\s*|Overview;|Photos;|About this restaurant|Hours:|Order online/i.test(t)) {
    return false;
  }
  if (/^Overview\.|Own this business\?/i.test(t)) return false;
  if (/\bPhoto of\b/i.test(t) && /\b\d+\s+reviews?\b/i.test(t)) return false;
  if (/\b(?:Ste|Suite|St|Blvd|Dr|Ave|Hwy)\b.*\b(?:LLC|Inc|Corp)\b/i.test(t) && !/\b(?:I |my |we |called|hired|used)\b/i.test(t)) {
    return false;
  }
  // Marketing / SEO aggregation copy (third-person, brand-voice).
  if (/holds a \d(?:\.\d)?-star|customer reviews?,? placing|stands out as|premier choice|combining\b/i.test(t)) {
    return false;
  }
  if (/customer satisfaction is our|stand by our work|24\/7|our team of (?:expert|professional)/i.test(t)) {
    return false;
  }
  if (
    /(?:customers|reviewers) consistently (?:praise|delivers|note)|reviews? from users? suggest|overall,? reviews?|customer feedback highlights|their commitment to/i.test(
      t,
    )
  ) {
    return false;
  }
  if (/^(?:At |Our |From general |Whether it'?s |Reliable )/i.test(t)) return false;
  // Third-person business / category description.
  if (/\bis your (?:reliable|local|trusted|premier|go-to|favorite)\b/i.test(t)) return false;
  if (/\b(?:Hotels?|Restaurants?|Cafes?|Bars?|Attractions?)\s+(?:with|in|near|of)\b/i.test(t)) return false;
  if (/\b(?:Inn|Hotel|Motel|Suite|Resort)\s+\w+\s+(?:features|offers|provides)\b/i.test(t)) return false;
  // Directory listings: phone + address blob.
  if (/(?:Phone(?:\s+Number)?:|Call \(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}|Visit (?:their|our) website)/i.test(t)) {
    return false;
  }
  // BBB directory boilerplate (only the listing card text, not real reviews).
  if (/Not BBB Accredited|See BBB rating|Find Local Branches|BBB Standards for Trust/i.test(t)) return false;
  // CSV / structured-data dumps.
  if (/","\w+","\w+",/.test(t)) return false;
  // Comparison lists ("biz1 (4/5). biz2 (3.5/5)").
  if (/\(\s*\d(?:\.\d)?\s*\/\s*5\s*\)\s*[.;]?\s+\w[\w &'-]+\s*\(\s*\d(?:\.\d)?\s*\/\s*5\s*\)/i.test(t)) {
    return false;
  }
  if (/^[A-Z0-9 ,.&'’-]+\s*\d+\s*[A-Z][a-z]+\s+(St|Ave|Rd|Blvd|Dr|Hwy|Way)\b/i.test(t)) return false;

  // Business-name relevance:
  //  - If the surrounding SERP block (title/URL) already names the business,
  //    we trust the snippet without an in-text check.
  //  - Otherwise, single-token names require their token; multi-token names
  //    require ≥2 distinct tokens (rules out cross-domain bleed where only one
  //    common word — e.g. "plumbing" — happens to match).
  if (!contextRelevant && relevanceTokens && relevanceTokens.length) {
    const lc = t.toLowerCase();
    const hits = relevanceTokens.filter((tok) => lc.includes(tok)).length;
    const needed = relevanceTokens.length >= 2 ? 2 : 1;
    if (hits < needed) return false;
  }

  // Strong positive signal: ends with the truncation marker Google appends to review excerpts.
  if (/Read more$/.test(t)) return true;

  const personalVoice =
    /(?:^|[\s\.])(?:I |We |My |Our |I've|We've|I'm|I am|I went|We went|I had|We had|I called|We called|Top answer:)\b/.test(
      t,
    );
  const opinion =
    /(amazing|terrible|awful|great|awesome|love|loved|hate|hated|recommend|disappointing|delicious|friendly|rude|fast|slow|clean|dirty|fresh|stale|perfect|horrible|wonderful|excellent|worst|best)/i.test(
      t,
    );

  // Require BOTH personal voice AND opinion to keep precision high in absence of "Read more" marker.
  return personalVoice && opinion;
}

const STOP_WORDS = new Set([
  "the", "and", "of", "for", "in", "on", "at", "to", "a", "an", "is", "by", "or", "from",
  "co", "inc", "llc", "ltd", "corp", "corporation", "company", "shop", "store", "the", "&",
]);

function relevanceTokensFor(businessName) {
  const toks = String(businessName || "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
  // Dedup; keep only distinctive tokens.
  return [...new Set(toks)];
}

function stripReadMore(text) {
  return text.replace(/\s*Read more\s*$/i, "").trim();
}

/** Parse organic result blocks; return raw review-shaped snippets with source attribution. */
function parseSerpBlocks(html, { relevanceTokens } = {}) {
  const $ = load(html);
  const out = [];

  // Modern Google SERP wraps each organic result in `.MjjYud` or `.tF2Cxc`.
  // Inside lives a link (`a[href^="http"]`), an optional aria-labelled star
  // widget ("Rated 4.5 out of 5"), and one or more excerpt containers
  // (`div.kb0PBd`).
  $("div.MjjYud, div.tF2Cxc, div.N54PNb").each((_, el) => {
    const block = $(el);
    const link = block.find('a[href^="http"]').first().attr("href") || "";
    const title = block.find("h3").first().text().trim();
    let domain = "";
    let pathStr = "";
    try {
      const u = new URL(link);
      domain = u.hostname.replace(/^www\./, "");
      pathStr = u.pathname;
    } catch {
      /* link unparseable */
    }
    const source = domainToSource(domain);

    // If the block title or URL path already mentions the business, the
    // snippet inherits that relevance — Google often truncates the snippet so
    // the brand name only survives in the title/URL.
    const blockHaystack = `${title} ${pathStr}`.toLowerCase();
    const blockHits = relevanceTokens
      ? relevanceTokens.filter((tok) => blockHaystack.includes(tok)).length
      : 0;
    const blockNeeded = relevanceTokens && relevanceTokens.length >= 2 ? 2 : 1;
    const contextRelevant = blockHits >= blockNeeded;

    const starLabel =
      block
        .find('[aria-label*="out of 5"], g-review-stars, [aria-label*="stars"]')
        .first()
        .attr("aria-label") || "";
    const starMatch = String(starLabel).match(/([0-5](?:\.[0-9])?)\s*out of\s*5/i);
    const starsRaw = starMatch ? parseFloat(starMatch[1]) : null;

    block.find("div.kb0PBd, div.A9Y9g, span.hgKElc").each((_, snippet) => {
      const raw = clean($(snippet).text());
      if (!looksLikeReviewExcerpt(raw, { relevanceTokens, contextRelevant })) return;
      // Skip Q&A community-result snippets: "5 answers · Top answer: …"
      if (/^\d+\s+answers?\s*[·•]/i.test(raw)) return;
      const text = stripReadMore(raw)
        // Strip "5 days ago — " / "Jun 10, 2015 — " style date prefixes Google injects.
        .replace(/^\d+\s+(?:hours?|days?|weeks?|months?|years?)\s+ago\s*[—-]?\s*/i, "")
        .replace(
          /^(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\.?\s+\d{1,2},?\s*\d{4}\s*[—-]?\s*/,
          "",
        )
        .trim();
      if (text.length < 30) return;
      // If no per-result rating, default to 4 stars for positive-voice
      // excerpts and 2 for negative-voice (LLM still re-scores via emotion).
      let stars = starsRaw ? Math.max(1, Math.min(5, Math.round(starsRaw))) : null;
      if (!stars) {
        const isNeg = /terrible|awful|hate|worst|horrible|rude|disappointing|never again|avoid/i.test(text);
        const isPos = /great|amazing|love|excellent|recommend|delicious|friendly|perfect|wonderful/i.test(text);
        stars = isNeg ? 2 : isPos ? 4 : 3;
      }
      out.push({
        id: stableId(source, text, ""),
        source,
        stars,
        text: text.slice(0, 1000),
        reviewer_name: null,
        scraped_at: toIso(""),
        _domain: domain,
      });
    });
  });

  return out;
}

/** Fallback: pull standalone quoted snippets from the rendered SERP body. */
function parseInlineQuotes(html, { relevanceTokens } = {}) {
  const out = [];
  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  const re = /Rated\s*(\d(?:\.\d)?)\s*out of\s*5[\s,]*[^"]{0,40}?["']([^"']{25,500})["']/gi;
  let m;
  while ((m = re.exec(stripped)) !== null) {
    const text = clean(m[2]);
    if (!looksLikeReviewExcerpt(text, { relevanceTokens })) continue;
    const stars = Math.max(1, Math.min(5, Math.round(parseFloat(m[1]))));
    out.push({
      id: stableId(DEFAULT_SOURCE, text, ""),
      source: DEFAULT_SOURCE,
      stars,
      text: text.slice(0, 1000),
      reviewer_name: null,
      scraped_at: toIso(""),
    });
  }
  return out;
}

/** Parse JSON-LD review nodes (rare on SERP but handles rich snippet results). */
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
        if (text && stars) {
          const cleaned = clean(String(text));
          if (cleaned.length < 20) continue;
          out.push({
            id: stableId(DEFAULT_SOURCE, cleaned, reviewer ?? ""),
            source: DEFAULT_SOURCE,
            stars: Math.max(1, Math.min(5, Math.round(Number(stars)))),
            text: cleaned.slice(0, 1000),
            reviewer_name: reviewer ?? null,
            scraped_at: toIso(r?.datePublished),
          });
        }
      }
    }
  });
  return out;
}

const PROFILE_URL_RULES = [
  {
    platform: "yelp",
    re: /https?:\/\/(?:www\.|m\.)?yelp\.com\/biz\/[a-z0-9-]+/gi,
    pick: (m) => m[0].replace(/^https?:\/\/m\.yelp\.com/i, "https://www.yelp.com").split(/[?#]/)[0],
  },
  {
    platform: "bbb",
    re: /https?:\/\/(?:www\.)?bbb\.org\/us\/[^/"'\s]+\/[^/"'\s]+\/profile\/[^/"'\s]+\/[^/"'\s]+-\d+-\d+/gi,
    pick: (m) => m[0].split(/[?#]/)[0],
  },
  {
    platform: "trustpilot",
    re: /https?:\/\/(?:[a-z]{2}\.)?trustpilot\.com\/review\/[^/?#'"\s]+/gi,
    pick: (m) => m[0].split(/[?#]/)[0],
  },
  {
    platform: "tripadvisor",
    re: /https?:\/\/(?:www\.)?tripadvisor\.(?:com|co\.uk)\/[^?"'\s]*_Review-[^?"'\s]+/gi,
    pick: (m) => m[0].split(/[?#]/)[0],
  },
];

/** Pull Yelp / BBB / Trustpilot / Tripadvisor profile URLs from a rendered SERP page. */
export function extractProfileUrlsFromHtml(html) {
  const out = {};
  if (!html) return out;
  for (const rule of PROFILE_URL_RULES) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(html)) !== null) {
      if (out[rule.platform]) break;
      const url = rule.pick(m);
      if (url.length > 20) out[rule.platform] = url;
    }
  }
  return out;
}

function buildQueries(businessName) {
  const quoted = `"${businessName}"`;
  const queries = [
    `${businessName} reviews`,
    `${quoted} reviews`,
    `${businessName} customer experience`,
    `${businessName} complaints`,
    `${quoted} customer review`,
    `site:yelp.com ${quoted}`,
    `site:tripadvisor.com ${quoted}`,
    `site:reddit.com ${quoted}`,
    `site:opentable.com ${quoted}`,
    `site:trustpilot.com ${quoted}`,
    `site:bbb.org ${quoted}`,
  ];
  return queries;
}

function placeNameFromMapsUrl(urlString) {
  try {
    const u = new URL(urlString);
    const q = decodeURIComponent(u.searchParams.get("q") || "")
      .replace(/\+/g, " ")
      .trim();
    if (q.length >= 3) return q;
    const m = u.pathname.match(/\/place\/([^/@]+)/);
    if (m) return decodeURIComponent(m[1]).replace(/\+/g, " ").trim();
  } catch {
    /* ignore */
  }
  return "";
}

/**
 * Expand maps.app.goo.gl / goo.gl short links to the full Maps URL and extract the place name.
 * Short links have no ?q= or /place/ segment until redirects are followed.
 */
export async function resolveGoogleMapsUrl(inputUrl) {
  let resolvedUrl = inputUrl;
  let placeName = placeNameFromMapsUrl(resolvedUrl);
  if (placeName.length >= 3) return { resolvedUrl, placeName };

  try {
    const res = await fetch(resolvedUrl, {
      redirect: "follow",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(20000),
    });
    resolvedUrl = res.url;
    placeName = placeNameFromMapsUrl(resolvedUrl);
  } catch {
    /* keep empty placeName */
  }
  return { resolvedUrl, placeName };
}

async function fetchMapsPluginJson(baseUrl, params, { timeoutMs = 120000, retries = 1 } = {}) {
  const token = getEnv().SCRAPE_DO_API_KEY;
  if (!token) throw new Error("SCRAPE_DO_API_KEY missing");
  const qs = new URLSearchParams({ token });
  for (const [k, v] of Object.entries(params)) {
    if (v != null && v !== "") qs.set(k, String(v));
  }
  const url = `${baseUrl}?${qs}`;
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      const body = await res.text();
      if (!res.ok) throw new Error(`scrape.do maps ${res.status} ${body.slice(0, 240)}`);
      return JSON.parse(body);
    } catch (e) {
      lastErr = e;
      if (attempt < retries) await new Promise((r) => setTimeout(r, 1500));
    }
  }
  throw lastErr;
}

/** Parse data_id / place_id / data_cid from a resolved Google Maps URL. */
export function extractMapsIdsFromUrl(urlString) {
  const out = { data_id: null, place_id: null, data_cid: null };
  try {
    const raw = decodeURIComponent(String(urlString || ""));
    const dataM = raw.match(/1s(0x[a-f0-9]+:0x[a-f0-9]+)/i);
    if (dataM) out.data_id = dataM[1];
    const placeM = raw.match(/(ChIJ[a-zA-Z0-9_-]{20,})/);
    if (placeM) out.place_id = placeM[1];
    const cidM = raw.match(/[?&]cid=(\d{5,})/) || raw.match(/place\/\?cid=(\d{5,})/);
    if (cidM) out.data_cid = cidM[1];
  } catch {
    /* ignore */
  }
  return out;
}

/** Resolve Maps plugin identifiers via URL parse → Place API → Search API. */
export async function resolveMapsPlaceIds(resolvedUrl, placeName) {
  const fromUrl = extractMapsIdsFromUrl(resolvedUrl);
  if (fromUrl.data_id) return fromUrl;

  if (fromUrl.place_id || fromUrl.data_cid) {
    try {
      const placeParams = fromUrl.place_id
        ? { place_id: fromUrl.place_id }
        : { data_cid: fromUrl.data_cid };
      const place = await fetchMapsPluginJson(MAPS_PLACE_API, placeParams);
      const pr = place?.place_results;
      if (pr?.data_id) {
        return {
          data_id: pr.data_id,
          place_id: pr.place_id ?? fromUrl.place_id,
          data_cid: pr.data_cid ?? fromUrl.data_cid,
        };
      }
    } catch {
      /* fall through to search */
    }
    if (fromUrl.place_id) return fromUrl;
  }

  if (!placeName || placeName.length < 3) return fromUrl;

  try {
    const search = await fetchMapsPluginJson(MAPS_SEARCH_API, { q: placeName });
    const hit =
      search?.local_results?.find((r) =>
        String(r?.title || "")
          .toLowerCase()
          .includes(placeName.split(" ")[0].toLowerCase()),
      ) ?? search?.local_results?.[0];
    if (hit) {
      return {
        data_id: hit.data_id ?? null,
        place_id: hit.place_id ?? null,
        data_cid: hit.data_cid ?? null,
      };
    }
  } catch {
    /* ignore */
  }
  return fromUrl;
}

function mapPluginReviewToRow(r, sourceUrl) {
  const text = clean(r?.snippet || r?.extracted_snippet?.original || "");
  const stars = Math.round(Number(r?.rating) || 0);
  if (!text || text.length < 3 || stars < 1 || stars > 5) return null;
  const reviewer = r?.user?.name ? clean(String(r.user.name)) : null;
  const reviewId = r?.review_id ? String(r.review_id) : "";
  return {
    id: stableId("Google", text, reviewer || reviewId),
    source: "Google",
    stars,
    text: text.slice(0, 1500),
    reviewer_name: reviewer || null,
    scraped_at: toIso(r?.iso_date || r?.iso_date_of_last_edit || ""),
    source_url: sourceUrl,
  };
}

/**
 * Paginated native Google Maps reviews via scrape.do Maps Reviews plugin.
 * @returns {Promise<Array>} review rows; may include `_totalListed` on first page
 */
export async function scrapeGoogleMapsReviewsApi(resolvedUrl, placeName, opts = {}) {
  const maxReviews = opts.maxReviews ?? 300;
  const numPerPage = Math.min(20, Math.max(1, opts.numPerPage ?? 20));
  const sortBy = opts.sortBy ?? "newestFirst";

  const ids = await resolveMapsPlaceIds(resolvedUrl, placeName);
  if (!ids.data_id && !ids.place_id) return [];

  const baseParams = { num: numPerPage, sort_by: sortBy, hl: "en", gl: "us" };
  if (ids.data_id) baseParams.data_id = ids.data_id;
  else baseParams.place_id = ids.place_id;

  const out = [];
  const seen = new Set();
  let nextToken = null;
  let pages = 0;
  let googleListedCount = null;
  const maxPages = Math.ceil(maxReviews / numPerPage) + 3;

  while (out.length < maxReviews && pages < maxPages) {
    pages++;
    const pageParams = { ...baseParams };
    if (nextToken) pageParams.next_page_token = nextToken;

    let data;
    try {
      data = await fetchMapsPluginJson(MAPS_REVIEWS_API, pageParams, { retries: 1 });
    } catch (e) {
      if (pages === 1) throw e;
      break;
    }

    if (pages === 1 && data?.place_info?.reviews != null) {
      googleListedCount = data.place_info.reviews;
    }

    for (const r of data?.reviews ?? []) {
      const row = mapPluginReviewToRow(r, resolvedUrl);
      if (row && !seen.has(row.id)) {
        seen.add(row.id);
        out.push(row);
      }
    }

    nextToken = data?.pagination?.next_page_token;
    if (!nextToken) break;
  }

  const rows = out.slice(0, maxReviews);
  if (googleListedCount != null) rows._googleListedCount = googleListedCount;
  return rows;
}

/** Lightweight SERP pass to find Yelp/BBB/Trustpilot profile URLs (no review excerpts). */
export async function discoverReviewProfileUrls(businessName) {
  const quoted = `"${businessName}"`;
  const queries = [
    `site:yelp.com/biz ${quoted}`,
    `site:bbb.org/profile ${quoted}`,
    `site:trustpilot.com/review ${quoted}`,
    `site:tripadvisor.com ${quoted}`,
  ];
  const profileUrls = {};
  for (const q of queries) {
    try {
      const url = `https://www.google.com/search?q=${encodeURIComponent(q)}&hl=en&gl=us&num=10`;
      const html = await fetchHtmlResilient(url, { render: true, super: true, timeoutMs: 60000 });
      if (looksBlocked(html)) continue;
      for (const [platform, profileUrl] of Object.entries(extractProfileUrlsFromHtml(html))) {
        if (!profileUrls[platform]) profileUrls[platform] = profileUrl;
      }
    } catch {
      /* next query */
    }
  }
  return profileUrls;
}

/** Direct Google Maps URL → native reviews API, then SERP fallback. */
export async function scrapeGoogleByUrl(inputUrl, opts = {}) {
  const { resolvedUrl, placeName } = await resolveGoogleMapsUrl(inputUrl);
  if (!placeName || placeName.length < 3) return [];

  const maxReviews = opts.maxReviews ?? 300;

  try {
    const apiRows = await scrapeGoogleMapsReviewsApi(resolvedUrl, placeName, {
      maxReviews,
      sortBy: "newestFirst",
    });
    if (apiRows.length >= 5) {
      const profileUrls = await discoverReviewProfileUrls(placeName);
      apiRows._profileUrls = profileUrls;
      apiRows._mapsApi = true;
      return apiRows;
    }
  } catch (e) {
    console.warn("[google] Maps Reviews API:", e.message);
  }

  return scrapeGoogle(placeName, { maxQueries: opts.maxQueries ?? 12, target: opts.target ?? 100 });
}

export async function scrapeGoogle(
  businessName,
  { maxQueries = 10, target = 80 } = {},
) {
  const queries = buildQueries(businessName).slice(0, maxQueries);
  const relevanceTokens = relevanceTokensFor(businessName);
  const byId = new Map();
  const profileUrls = {};

  for (const q of queries) {
    if (byId.size >= target) break;
    try {
      const url = `https://www.google.com/search?q=${encodeURIComponent(q)}&hl=en&gl=us&num=20`;
      const html = await fetchHtmlResilient(url, {
        render: true,
        super: true,
        timeoutMs: 90000,
      });
      if (looksBlocked(html)) continue;
      for (const [platform, profileUrl] of Object.entries(extractProfileUrlsFromHtml(html))) {
        if (!profileUrls[platform]) profileUrls[platform] = profileUrl;
      }
      const found = [
        ...parseSerpBlocks(html, { relevanceTokens }),
        ...parseInlineQuotes(html, { relevanceTokens }),
        ...parseJsonLdReviews(html),
      ];
      for (const r of found) {
        if (!byId.has(r.id)) byId.set(r.id, r);
      }
    } catch {
      /* try next query */
    }
  }

  const rows = [...byId.values()].map(({ _domain, ...rest }) => rest);
  rows._profileUrls = profileUrls;
  return rows;
}

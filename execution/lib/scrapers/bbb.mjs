/**
 * BBB (Better Business Bureau) reviews. JS-rendered list, JSON-LD review nodes available.
 */
import { fetchHtmlResilient, load, stableId, clean, toIso, discoverViaGoogle, looksBlocked } from "./_base.mjs";

const SOURCE = "BBB";

async function findProfile(businessName) {
  const queries = [
    `${businessName} reviews`,
    `"${businessName}"`,
    `${businessName}`,
  ];
  // Canonical BBB profile URL ends with the slug+id segment, e.g.
  //   /us/wa/seattle/profile/coffee-shop/starbucks-corporation-1296-508039
  // Discovery often appends /addressId/NNNN, /customer-reviews, &ved=… etc.
  const profileRe = /(https?:\/\/(?:www\.)?bbb\.org\/us\/[a-z-]+\/[a-z-]+\/profile\/[a-z-]+\/[a-z0-9-]+-\d+-\d+)/i;
  for (const q of queries) {
    try {
      const urls = await discoverViaGoogle(q, "site:bbb.org");
      for (const raw of urls) {
        const m = raw.match(profileRe);
        if (m?.[1]) return m[1];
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

  // BBB 2026 DOM: `.bpr-review` cards, each containing the reviewer line, date, star count and body.
  // Card text shape: "Review from<Name>Date: <MM/DD/YYYY><N> star<s><body...>"
  $(".bpr-review").each((_, el) => {
    const node = $(el);
    const raw = clean(node.text());
    if (!raw || raw.length < 30) return;

    // Header shape (no spaces between segments): "Review from<Name>Date: <MM/DD/YYYY><N> stars?"
    const headerRe = /Review from\s*(.+?)\s*Date:\s*([0-9]{1,2}\/[0-9]{1,2}\/[0-9]{2,4})\s*(\d)\s*stars?/i;
    const headerMatch = raw.match(headerRe);
    let reviewer = null;
    let stars = null;
    let dateIso = new Date().toISOString();
    let body = raw;
    if (headerMatch) {
      reviewer = headerMatch[1].trim() || null;
      stars = Math.max(1, Math.min(5, parseInt(headerMatch[3], 10)));
      const d = new Date(headerMatch[2]);
      if (Number.isFinite(d.getTime())) dateIso = d.toISOString();
      const endIdx = (headerMatch.index ?? 0) + headerMatch[0].length;
      body = raw.slice(endIdx).trim();
    } else {
      const starM = raw.match(/(\d)\s*stars?/i);
      if (starM) {
        stars = Math.max(1, Math.min(5, parseInt(starM[1], 10)));
        body = raw.slice((starM.index ?? 0) + starM[0].length).trim();
      }
      const reviewerM = raw.match(/Review from\s*(.+?)Date:/i);
      if (reviewerM) reviewer = reviewerM[1].trim();
    }

    body = body
      .replace(/\bREMOVED\b/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (body.length < 15 || !stars) return;

    out.push({
      id: stableId(SOURCE, body, reviewer ?? ""),
      source: SOURCE,
      stars,
      text: body.slice(0, 1000),
      reviewer_name: reviewer || null,
      scraped_at: dateIso,
    });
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

async function paginateBBB(profile, { maxPages = 4 } = {}) {
  if (!profile) return [];
  let base = profile.split("#")[0].split("?")[0];
  if (!/customer-reviews|business-reviews/.test(base)) {
    base = base.replace(/\/?$/, "") + "/customer-reviews";
  }
  const all = [];

  for (let page = 1; page <= maxPages; page++) {
    const url = page === 1 ? base : `${base}?page=${page}`;
    try {
      const html = await fetchHtmlResilient(url, { render: true, super: true, timeoutMs: 90000 });
      const rows = [...parseDomReviews(html), ...parseJsonLdReviews(html)];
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

  const seen = new Map();
  for (const r of all) if (!seen.has(r.id)) seen.set(r.id, r);
  return [...seen.values()];
}

export async function scrapeBBBByUrl(inputUrl, opts = {}) {
  const profile = String(inputUrl).split("#")[0].split("?")[0];
  return paginateBBB(profile, { maxPages: opts.maxPages ?? 8 });
}

export async function scrapeBBB(businessName, { maxPages = 4 } = {}) {
  const profile = await findProfile(businessName);
  return paginateBBB(profile, { maxPages });
}

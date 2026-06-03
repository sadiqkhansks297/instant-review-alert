/**
 * Scrape reviews from 1–3 user-provided URLs (no brand search).
 */
import { classifyUrl } from "./scrapers/classify.mjs";
import { scrapeTrustpilotByUrl, scrapeTrustpilot } from "./scrapers/trustpilot.mjs";
import { scrapeBBBByUrl, scrapeBBB } from "./scrapers/bbb.mjs";
import { scrapeYelpByUrl, scrapeYelp } from "./scrapers/yelp.mjs";
import { scrapeTripadvisorByUrl, scrapeTripadvisor } from "./scrapers/tripadvisor.mjs";
import { scrapeGoogleByUrl, scrapeGoogle, resolveGoogleMapsUrl } from "./scrapers/google.mjs";
import { fetchHtmlResilient, load, stableId, clean, toIso, looksBlocked } from "./scrapers/_base.mjs";

const FETCHERS = {
  trustpilot: (url, opts) => scrapeTrustpilotByUrl(url, opts),
  bbb: (url, opts) => scrapeBBBByUrl(url, opts),
  yelp: (url, opts) => scrapeYelpByUrl(url, opts),
  tripadvisor: (url, opts) => scrapeTripadvisorByUrl(url, opts),
  google_maps: (url, opts) => scrapeGoogleByUrl(url, opts),
  reddit: (url, opts) => scrapeGenericPage(url, "Reddit", opts),
  facebook: (url, opts) => scrapeGenericPage(url, "Facebook", opts),
  opentable: (url, opts) => scrapeGenericPage(url, "OpenTable", opts),
  unknown: (url, opts) => scrapeGenericPage(url, "Web", opts),
};

const NAME_SCRAPERS = {
  yelp: scrapeYelp,
  bbb: scrapeBBB,
  trustpilot: scrapeTrustpilot,
  tripadvisor: scrapeTripadvisor,
};

/** When SERP hands us a weak/wrong profile URL, try the name-based discoverer. */
async function scrapePlatformByName(platform, businessName, opts = {}) {
  const fn = NAME_SCRAPERS[platform];
  if (!fn || !businessName || businessName.length < 3) return [];
  try {
    return await fn(businessName, opts);
  } catch {
    return [];
  }
}

async function serpFallback(slug, label) {
  if (!slug || slug.length < 3) return [];
  try {
    return await scrapeGoogle(slug, { maxQueries: 10, target: 60 });
  } catch {
    return [];
  }
}

/** Generic: fetch page + pull review-shaped blocks from JSON-LD and DOM. */
async function scrapeGenericPage(url, sourceLabel, { maxPages = 1 } = {}) {
  const out = [];
  try {
    const html = await fetchHtmlResilient(url, { render: true, super: true, timeoutMs: 90000 });
    if (looksBlocked(html)) return serpFallback(new URL(url).hostname.replace(/^www\./, ""), sourceLabel);

    const $ = load(html);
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
          const text = r?.reviewBody ?? r?.description;
          const stars = r?.reviewRating?.ratingValue ?? r?.rating?.ratingValue;
          if (text && stars) {
            const t = clean(String(text));
            if (t.length > 20) {
              out.push({
                id: stableId(sourceLabel, t, r?.author?.name ?? ""),
                source: sourceLabel,
                stars: Math.max(1, Math.min(5, Math.round(Number(stars)))),
                text: t.slice(0, 1000),
                reviewer_name: r?.author?.name ?? null,
                scraped_at: toIso(r?.datePublished),
              });
            }
          }
        }
      }
    });

    $("p, blockquote, div[data-testid], span").each((_, el) => {
      if (out.length >= 40) return;
      const t = clean($(el).text());
      if (t.length < 50 || t.length > 500) return;
      if (!/(I |We |My |great|terrible|recommend|awful|love|hate|service|staff)/i.test(t)) return;
      const parent = $(el).parent().text();
      const starM = parent.match(/([1-5])\s*(?:star|\/\s*5)/i);
      const stars = starM ? parseInt(starM[1], 10) : 3;
      out.push({
        id: stableId(sourceLabel, t, ""),
        source: sourceLabel,
        stars,
        text: t.slice(0, 1000),
        reviewer_name: null,
        scraped_at: new Date().toISOString(),
      });
    });
  } catch {
    /* fall through */
  }
  return out.slice(0, 80);
}

export async function scrapeFromUrls(urls, { target = 300 } = {}) {
  const meta = [];
  const all = [];

  await Promise.all(
    urls.slice(0, 3).map(async (raw) => {
      const classified = classifyUrl(raw);
      let { platform, normalizedUrl, slug, label } = classified;
      if (platform === "google_maps" && (!slug || slug.length < 3)) {
        const resolved = await resolveGoogleMapsUrl(normalizedUrl);
        slug = resolved.placeName;
        if (resolved.placeName) normalizedUrl = resolved.resolvedUrl;
      }
      const t0 = Date.now();
      try {
        const fetcher = FETCHERS[platform] ?? FETCHERS.unknown;
        let rows = await fetcher(normalizedUrl, { maxPages: 10 });
        const profileUrls = rows._profileUrls ?? {};
        if (rows._profileUrls) delete rows._profileUrls;

        if (platform === "google_maps" && slug) {
          const platformsToTry = new Set([
            ...Object.keys(profileUrls),
            "yelp",
            "bbb",
            "trustpilot",
            "tripadvisor",
          ]);

          const discovered = await Promise.all(
            [...platformsToTry].map(async (pf) => {
              const profileUrl = profileUrls[pf];
              const profileFetcher = FETCHERS[pf];
              const pt0 = Date.now();
              let pr = [];
              if (profileUrl && profileFetcher) {
                try {
                  pr = await profileFetcher(profileUrl, { maxPages: 10 });
                } catch {
                  /* try name fallback */
                }
              }
              if (pr.length < 5) {
                const byName = await scrapePlatformByName(pf, slug, { maxPages: 10 });
                if (byName.length > pr.length) pr = byName;
              }
              return { pf, profileUrl: profileUrl ?? `name:${slug}`, rows: pr, ms: Date.now() - pt0 };
            }),
          );

          for (const { pf, profileUrl, rows: pr, ms: pms } of discovered) {
            if (!pr.length) continue;
            for (const r of pr) r.source_url = profileUrl;
            rows.push(...pr);
            meta.push({
              url: profileUrl,
              platform: pf,
              label: classifyUrl(profileUrl.startsWith("http") ? profileUrl : `https://${pf}.com`).label,
              ok: true,
              count: pr.length,
              ms: pms,
              discovered: true,
            });
          }
        }

        if (rows.length < 5 && slug) {
          const extra = await serpFallback(slug, label);
          const extraProfiles = extra._profileUrls ?? {};
          if (extra._profileUrls) delete extra._profileUrls;
          rows = [...rows, ...extra];
          if (platform !== "google_maps" && Object.keys(extraProfiles).length) {
            for (const [pf, profileUrl] of Object.entries(extraProfiles)) {
              const profileFetcher = FETCHERS[pf];
              if (!profileFetcher || rows.some((r) => r.source_url === profileUrl)) continue;
              try {
                const pr = await profileFetcher(profileUrl, { maxPages: 10 });
                for (const r of pr) r.source_url = profileUrl;
                rows.push(...pr);
              } catch {
                /* skip */
              }
            }
          }
        }
        for (const r of rows) {
          if (!r.source_url) r.source_url = normalizedUrl;
        }
        all.push(...rows);
        meta.push({
          url: normalizedUrl,
          platform,
          label,
          ok: true,
          count: rows.length,
          ms: Date.now() - t0,
        });
      } catch (err) {
        const fallback = slug ? await serpFallback(slug, label) : [];
        for (const r of fallback) r.source_url = normalizedUrl;
        all.push(...fallback);
        meta.push({
          url: normalizedUrl,
          platform,
          label,
          ok: fallback.length > 0,
          count: fallback.length,
          error: err.message,
          ms: Date.now() - t0,
        });
      }
    }),
  );

  const seen = new Map();
  for (const r of all) {
    if (!seen.has(r.id)) seen.set(r.id, r);
  }
  const deduped = [...seen.values()].sort((a, b) => new Date(b.scraped_at) - new Date(a.scraped_at));

  const result = deduped.slice(0, 500);
  result._meta = meta;
  result._target_hit = result.length >= target;
  return result;
}

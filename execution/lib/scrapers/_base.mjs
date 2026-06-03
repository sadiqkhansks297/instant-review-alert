/**
 * Shared scrape.do helpers. Per-platform extractors live in sibling files.
 *
 * Conventions:
 *  - All extractors return [{ id, source, stars, text, reviewer_name, scraped_at, source_url }]
 *  - id is stable for dedupe: `${source}:${text-hash}:${reviewer-hash}`
 *  - Networking errors surface as thrown Error; orchestration in lib/scrape.mjs catches per-source
 */
import * as cheerio from "cheerio";
import { createHash } from "crypto";
import { getEnv } from "../env.mjs";

const SCRAPE_DO_BASE = "https://api.scrape.do/";

// Match only the visible "block screen" titles, not random script text.
const BLOCKED_TITLE_RE = /<title[^>]*>\s*(?:just a moment|attention required|access denied|please verify you are a human)/i;
const BLOCKED_BODY_RE = /(?:<h1[^>]*>\s*(?:access denied|attention required|just a moment))|cf-browser-verification|cf-challenge|please enable javascript and cookies/i;

function buildScrapeDoUrl(targetUrl, { render = false, geoCode = "us", super: superMode = false, playWithBrowser = null, customWait = null } = {}) {
  const token = getEnv().SCRAPE_DO_API_KEY;
  if (!token) throw new Error("SCRAPE_DO_API_KEY missing");
  // Manual encoding — URLSearchParams breaks JSON array brackets for playWithBrowser.
  const parts = [`token=${encodeURIComponent(token)}`, `url=${encodeURIComponent(targetUrl)}`];
  if (render || (playWithBrowser && playWithBrowser.length)) parts.push("render=true");
  if (geoCode) parts.push(`geoCode=${encodeURIComponent(geoCode)}`);
  if (superMode) parts.push("super=true");
  if (customWait) parts.push(`customWait=${customWait}`);
  if (playWithBrowser?.length) {
    parts.push(`playWithBrowser=${encodeURIComponent(JSON.stringify(playWithBrowser))}`);
  }
  return `${SCRAPE_DO_BASE}?${parts.join("&")}`;
}

export async function fetchHtml(targetUrl, { render = false, geoCode = "us", super: superMode = false, customWait = null, timeoutMs = 60000 } = {}) {
  const apiUrl = buildScrapeDoUrl(targetUrl, { render, geoCode, super: superMode, customWait });
  const res = await fetch(apiUrl, { signal: AbortSignal.timeout(timeoutMs) });
  const body = await res.text();
  if (!res.ok) throw new Error(`scrape.do ${res.status} ${body.slice(0, 200)}`);
  return body;
}

/**
 * Headless browser: scroll/wait/click. Hobby plan: WORKS only on test domains; rejected by
 * many commercial sites (Yelp, Google) with a misleading "without Render" 400.
 * Callers must handle the throw and fall back to plain render.
 */
export async function fetchHtmlBrowser(
  targetUrl,
  { playWithBrowser = [], geoCode = "us", super: superMode = true, timeoutMs = 150000 } = {},
) {
  const apiUrl = buildScrapeDoUrl(targetUrl, {
    render: true,
    geoCode,
    super: superMode,
    playWithBrowser,
  });
  const res = await fetch(apiUrl, { signal: AbortSignal.timeout(timeoutMs) });
  const body = await res.text();
  if (!res.ok) throw new Error(`scrape.do browser ${res.status} ${body.slice(0, 200)}`);
  return body;
}

export function scrollFeedScript({ scrolls = 4, waitMs = 2500, scrollPx = 1800 } = {}) {
  const steps = [{ Action: "Wait", Timeout: 4000 }];
  for (let i = 0; i < scrolls; i++) {
    steps.push({ Action: "ScrollY", Value: scrollPx });
    steps.push({ Action: "Wait", Timeout: waitMs });
  }
  return steps;
}

/** Try with render, escalate to super proxy if the HTML smells blocked. */
export async function fetchHtmlResilient(targetUrl, opts = {}) {
  const first = await fetchHtml(targetUrl, opts);
  if (!looksBlocked(first)) return first;
  return fetchHtml(targetUrl, { ...opts, super: true });
}

/**
 * Best-effort: try playWithBrowser first; if 400 (plan/domain gated), fall back to render+super.
 */
export async function fetchHtmlBrowserResilient(targetUrl, { playWithBrowser, ...opts } = {}) {
  const script = playWithBrowser ?? scrollFeedScript();
  try {
    const html = await fetchHtmlBrowser(targetUrl, { playWithBrowser: script, ...opts });
    if (!looksBlocked(html)) return html;
  } catch {
    /* domain probably gated — fall back below */
  }
  return fetchHtmlResilient(targetUrl, { render: true, super: true, ...opts });
}

/**
 * Heuristic: a page is "blocked" only when the visible page is a challenge / denial screen.
 * Random WAF helper scripts embedded in normal pages must NOT trigger this.
 */
export function looksBlocked(html) {
  const s = html ?? "";
  if (!s) return true;
  if (BLOCKED_TITLE_RE.test(s)) return true;
  // Tiny page with body match
  if (s.length < 20000 && BLOCKED_BODY_RE.test(s)) return true;
  return false;
}

export function load(html) {
  return cheerio.load(html ?? "");
}

export function stableId(source, text, reviewer = "") {
  const h = createHash("sha1").update(`${source}|${text}|${reviewer}`).digest("hex").slice(0, 16);
  return `${source.toLowerCase()}_${h}`;
}

export function parseStarsFromText(s) {
  if (!s) return null;
  const m = String(s).match(/([1-5](?:\.\d)?)\s*(?:star|\/\s*5|out of 5)/i);
  if (m) return Math.max(1, Math.min(5, Math.round(parseFloat(m[1]))));
  const direct = String(s).match(/^([1-5])$/);
  if (direct) return parseInt(direct[1], 10);
  return null;
}

export function clean(s) {
  return (s ?? "").replace(/\s+/g, " ").trim();
}

export function toIso(s) {
  if (!s) return new Date().toISOString();
  const d = new Date(s);
  return Number.isFinite(d.getTime()) ? d.toISOString() : new Date().toISOString();
}

export function googleSearchUrl(query) {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}&num=20&hl=en`;
}

export async function discoverViaGoogle(query, siteFilter) {
  const html = await fetchHtml(googleSearchUrl(`${query} ${siteFilter}`));
  const $ = load(html);
  const urls = new Set();

  $("a").each((_, el) => {
    const href = $(el).attr("href") ?? "";
    const m = href.match(/\/url\?q=(https?:\/\/[^&]+)/);
    if (m) {
      try {
        urls.add(decodeURIComponent(m[1]));
      } catch {
        /* ignore */
      }
    } else if (/^https?:\/\//.test(href)) {
      urls.add(href);
    }
  });

  const text = html ?? "";
  const re = /https?:\/\/[^\s"'<>]+/g;
  let match;
  while ((match = re.exec(text)) !== null) {
    urls.add(match[0].replace(/[).,;]+$/, ""));
  }

  return [...urls];
}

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

export async function fetchHtml(targetUrl, { render = false, geoCode = "us", super: superMode = false, timeoutMs = 60000 } = {}) {
  const token = getEnv().SCRAPE_DO_API_KEY;
  if (!token) throw new Error("SCRAPE_DO_API_KEY missing");
  const params = new URLSearchParams({ token, url: targetUrl });
  if (render) params.set("render", "true");
  if (geoCode) params.set("geoCode", geoCode);
  if (superMode) params.set("super", "true");
  const res = await fetch(`${SCRAPE_DO_BASE}?${params}`, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`scrape.do ${res.status} ${targetUrl.slice(0, 80)}`);
  return res.text();
}

/** Try with render, escalate to super proxy if the HTML smells blocked. */
export async function fetchHtmlResilient(targetUrl, opts = {}) {
  const first = await fetchHtml(targetUrl, opts);
  if (!looksBlocked(first)) return first;
  return fetchHtml(targetUrl, { ...opts, super: true });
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

/**
 * Classify a user-pasted review URL into a platform + normalized fetch target.
 */
const PLATFORMS = [
  { id: "trustpilot", re: /trustpilot\.(?:com|co\.uk)/i, label: "Trustpilot" },
  { id: "yelp", re: /(?:www\.|m\.)?yelp\.com\/biz\//i, label: "Yelp" },
  { id: "bbb", re: /bbb\.org/i, label: "BBB" },
  { id: "tripadvisor", re: /tripadvisor\.(?:com|co\.uk)/i, label: "Tripadvisor" },
  { id: "google_maps", re: /google\.com\/maps|maps\.app\.goo\.gl|goo\.gl\/maps/i, label: "Google" },
  { id: "reddit", re: /reddit\.com/i, label: "Reddit" },
  { id: "facebook", re: /facebook\.com|fb\.com/i, label: "Facebook" },
  { id: "opentable", re: /opentable\.com/i, label: "OpenTable" },
];

function normalizeUrl(raw) {
  let u = String(raw || "").trim();
  if (!u) return null;
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  try {
    const parsed = new URL(u);
    parsed.hash = "";
    return parsed.toString();
  } catch {
    return null;
  }
}

/** Human-readable slug / place name for SERP fallback. */
export function extractSlug(url, platform) {
  try {
    const u = new URL(url);
    const path = decodeURIComponent(u.pathname);
    if (platform === "trustpilot") {
      const m = path.match(/\/review\/([^/]+)/i);
      return m?.[1]?.replace(/^www\./, "").replace(/\.com$/, "").replace(/-/g, " ") ?? "";
    }
    if (platform === "yelp") {
      const m = path.match(/\/biz\/([a-z0-9-]+)/i);
      return m?.[1]?.replace(/-/g, " ") ?? "";
    }
    if (platform === "bbb") {
      const m = path.match(/\/profile\/[^/]+\/([^/]+-\d+-\d+)/i);
      return m?.[1]?.replace(/-/g, " ") ?? "";
    }
    if (platform === "tripadvisor") {
      const m = path.match(/(?:Restaurant|Hotel|Attraction)_Review-[^-]+-[^-]+-(.+?)(?:-\d+)?\.html/i)
        || path.match(/-d\d+-(.+)/i);
      return m?.[1]?.replace(/_/g, " ").replace(/-/g, " ") ?? "";
    }
    if (platform === "google_maps") {
      const place = u.searchParams.get("q") || path.match(/\/place\/([^/@]+)/)?.[1];
      return place ? decodeURIComponent(place).replace(/\+/g, " ") : "";
    }
    return path.split("/").filter(Boolean).slice(-1)[0]?.replace(/-/g, " ") ?? "";
  } catch {
    return "";
  }
}

export function classifyUrl(raw) {
  const normalizedUrl = normalizeUrl(raw);
  if (!normalizedUrl) {
    return { platform: "unknown", label: "Unknown", normalizedUrl: raw, slug: "" };
  }
  const hit = PLATFORMS.find((p) => p.re.test(normalizedUrl));
  const platform = hit?.id ?? "unknown";
  const slug = extractSlug(normalizedUrl, platform);
  return {
    platform,
    label: hit?.label ?? "Web",
    normalizedUrl,
    slug,
  };
}

export function platformBadge(platform) {
  const map = Object.fromEntries(PLATFORMS.map((p) => [p.id, p.label]));
  return map[platform] ?? "Web";
}

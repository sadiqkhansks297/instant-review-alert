/** Client-side URL classifier (mirrors execution/lib/scrapers/classify.mjs). */

const RULES: { id: string; re: RegExp; label: string }[] = [
  { id: "trustpilot", re: /trustpilot\./i, label: "Trustpilot" },
  { id: "yelp", re: /yelp\.com\/biz\//i, label: "Yelp" },
  { id: "bbb", re: /bbb\.org/i, label: "BBB" },
  { id: "tripadvisor", re: /tripadvisor\./i, label: "Tripadvisor" },
  { id: "google_maps", re: /google\.com\/maps|maps\.app\.goo\.gl|goo\.gl\/maps/i, label: "Google" },
  { id: "reddit", re: /reddit\.com/i, label: "Reddit" },
  { id: "facebook", re: /facebook\.com/i, label: "Facebook" },
  { id: "opentable", re: /opentable\.com/i, label: "OpenTable" },
];

export function classifyUrl(raw: string) {
  const u = raw.trim();
  const hit = RULES.find((r) => r.re.test(u));
  return { platform: hit?.id ?? "unknown", label: hit?.label ?? "Web" };
}

export function platformBadge(platform: string) {
  return RULES.find((r) => r.id === platform)?.label ?? "Web";
}

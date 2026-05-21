import axios from "axios";

const SOURCES = [
  { id: "google", label: "Google", querySuffix: "google maps reviews" },
  { id: "yelp", label: "Yelp", querySuffix: "site:yelp.com" },
  { id: "nextdoor", label: "Nextdoor", querySuffix: "site:nextdoor.com reviews" },
  { id: "craigslist", label: "Craigslist", querySuffix: "site:craigslist.org reviews" },
  { id: "facebook", label: "Facebook", querySuffix: "site:facebook.com reviews" },
  { id: "trustpilot", label: "Trustpilot", querySuffix: "site:trustpilot.com" },
  { id: "bbb", label: "BBB", querySuffix: "site:bbb.org reviews" },
  { id: "offerup", label: "OfferUp", querySuffix: "site:offerup.com" },
];

export function mockReviews(businessName, zip) {
  const samples = [
    { source: "Google", stars: 1, text: "Showed up two hours late.", reviewer: "Sarah M." },
    { source: "Yelp", stars: 5, text: "Best service in years.", reviewer: "Jenna R." },
    { source: "Nextdoor", stars: 2, text: "Quoted $200, paid $580.", reviewer: "Devon T." },
    { source: "Craigslist", stars: 1, text: "Never showed for the appointment.", reviewer: "Marco L." },
    { source: "Facebook", stars: 4, text: "Fast and friendly staff.", reviewer: "Priya K." },
    { source: "Trustpilot", stars: 5, text: "Highly recommend.", reviewer: "Cara V." },
    { source: "BBB", stars: 2, text: "Hard to reach by phone.", reviewer: "Alex P." },
    { source: "OfferUp", stars: 3, text: "Product worked one week only.", reviewer: "Hassan O." },
  ];
  return samples.map((r, i) => ({
    id: `mock-${i}`,
    source: r.source,
    stars: r.stars,
    text: `${r.text} (${businessName}, ${zip})`,
    reviewer: r.reviewer,
    scraped_at: new Date().toISOString(),
  }));
}

export async function scrapeDoFetch(targetUrl, token, { render = false, geoCode } = {}) {
  const params = new URLSearchParams({ token, url: targetUrl });
  if (render) params.set("render", "true");
  if (geoCode) params.set("geoCode", geoCode);
  const res = await axios.get(`https://api.scrape.do/?${params.toString()}`, {
    timeout: 45000,
    responseType: "text",
    transformResponse: (v) => v,
    validateStatus: () => true,
  });
  if (res.status >= 400) {
    throw new Error(`scrape.do ${res.status}`);
  }
  return typeof res.data === "string" ? res.data : String(res.data ?? "");
}

function htmlToText(html) {
  if (!html) return "";
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<\/(p|div|li|h\d|br|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{2,}/g, "\n");
}

function extractReviewSnippets(html, source) {
  const text = htmlToText(html);
  if (!text) return [];
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 30 && /[a-z]/i.test(l) && !/^[A-Z\s]+$/.test(l));

  const out = [];
  const seen = new Set();
  for (const line of lines) {
    if (out.length >= 4) break;
    const key = line.slice(0, 80).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const starMatch = line.match(/([1-5])\s*(?:star|\/\s*5|out of 5)/i);
    const stars = starMatch ? Math.min(5, Math.max(1, parseInt(starMatch[1], 10))) : 3;

    out.push({
      id: `${source}-${out.length}-${Date.now()}`,
      source,
      stars,
      text: line.slice(0, 280),
      reviewer: "Public reviewer",
      scraped_at: new Date().toISOString(),
    });
  }
  return out;
}

export async function scrapePublicReviews(businessName, zip, scrapeDoToken) {
  if (!scrapeDoToken || scrapeDoToken.includes("YOUR_")) {
    return mockReviews(businessName, zip);
  }

  const all = [];
  const baseQuery = `"${businessName}" ${zip} reviews`;

  for (const src of SOURCES.slice(0, 5)) {
    const serpUrl = `https://www.google.com/search?q=${encodeURIComponent(`${baseQuery} ${src.querySuffix}`)}&num=10&hl=en`;
    try {
      const html = await scrapeDoFetch(serpUrl, scrapeDoToken, { geoCode: "us" });
      all.push(...extractReviewSnippets(html, src.label));
    } catch (err) {
      console.warn(`[scrape.do] ${src.label}:`, err.message);
    }
  }

  return all.length > 0 ? all : mockReviews(businessName, zip);
}

export async function analyzeReviewsWithDeepSeek(reviews, businessName, deepseekKey) {
  const fallback = {
    alerts: reviews
      .filter((r) => r.stars <= 2)
      .map((r) => ({
        review_id: r.id,
        severity: "high",
        message: `Bad ${r.stars}★ on ${r.source}: respond before more eyeballs.`,
        source: r.source,
        stars: r.stars,
        excerpt: r.text,
      })),
    micro_themes: [
      { phrase: "long wait", count: 3, sources: ["Google", "Yelp"] },
      { phrase: "rude staff", count: 2, sources: ["Nextdoor"] },
      { phrase: "cold food", count: 2, sources: ["Yelp"] },
    ],
  };

  if (!deepseekKey || deepseekKey.includes("YOUR_")) return fallback;

  const prompt = `You analyze local business reviews for "${businessName}".
Reviews JSON:
${JSON.stringify(reviews.slice(0, 40), null, 0)}

Return ONLY JSON:
{
  "alerts": [
    {
      "review_id": "id from input",
      "severity": "high|medium",
      "message": "one-line immediate alert for owner",
      "source": "platform",
      "stars": number,
      "excerpt": "short quote"
    }
  ],
  "micro_themes": [
    { "phrase": "2-4 word theme like long line", "count": number, "sources": ["Google","Yelp"] }
  ]
}
Flag 1-2 star reviews as high severity alerts. micro_themes must be ultra-short phrases.`;

  const dsResponse = await axios.post(
    "https://api.deepseek.com/chat/completions",
    {
      model: "deepseek-chat",
      messages: [{ role: "user", content: prompt }],
      response_format: { type: "json_object" },
      temperature: 0.15,
    },
    { headers: { Authorization: `Bearer ${deepseekKey}` } },
  );

  return JSON.parse(dsResponse.data.choices[0].message.content);
}

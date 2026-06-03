import { createHash } from "crypto";

const TTL_MS = 24 * 60 * 60 * 1000;

function normalizeUrlForHash(url) {
  try {
    const u = new URL(url.trim());
    u.hash = "";
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
    return u.toString();
  } catch {
    return url.trim().toLowerCase();
  }
}

export function hashUrls(urls) {
  const normalized = [...urls].map(normalizeUrlForHash).sort();
  return createHash("sha256").update(normalized.join("|")).digest("hex");
}

export async function getCachedReport(supabase, urlHash) {
  if (!supabase) return null;
  const since = new Date(Date.now() - TTL_MS).toISOString();
  const { data, error } = await supabase
    .from("cached_reports")
    .select("report, created_at")
    .eq("url_hash", urlHash)
    .gte("created_at", since)
    .maybeSingle();
  if (error) {
    console.warn("[cache] read:", error.message);
    return null;
  }
  return data?.report ?? null;
}

export async function saveCachedReport(supabase, urlHash, urls, report) {
  if (!supabase) return;
  const { error } = await supabase.from("cached_reports").upsert(
    {
      url_hash: urlHash,
      urls,
      report,
      review_count: report.review_count ?? 0,
      created_at: new Date().toISOString(),
    },
    { onConflict: "url_hash" },
  );
  if (error) console.warn("[cache] write:", error.message);
}

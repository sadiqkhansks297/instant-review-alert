export function parseAppNext(next?: string): {
  to: "/app";
  search?: { urls?: string[] };
} {
  if (!next?.startsWith("/app")) return { to: "/app" };
  try {
    const u = new URL(next, "http://local");
    const urls = u.searchParams.getAll("url").filter(Boolean);
    if (urls.length) return { to: "/app", search: { urls } };
    const single = u.searchParams.get("urls");
    if (single) {
      try {
        const parsed = JSON.parse(single);
        if (Array.isArray(parsed)) return { to: "/app", search: { urls: parsed } };
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* ignore */
  }
  return { to: "/app" };
}

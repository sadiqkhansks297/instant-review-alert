export function parseAppNext(next?: string): {
  to: "/app";
  search?: { businessName?: string; zip?: string };
} {
  if (!next?.startsWith("/app")) return { to: "/app" };
  try {
    const u = new URL(next, "http://local");
    const businessName = u.searchParams.get("businessName") || undefined;
    const zip = u.searchParams.get("zip") || undefined;
    if (businessName || zip) return { to: "/app", search: { businessName, zip } };
  } catch {
    /* ignore */
  }
  return { to: "/app" };
}

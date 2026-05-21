/** API base: empty in dev (Vite proxies /api → :3001). Set VITE_API_BASE_URL in production. */
export const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? "";

export function apiUrl(path: string): string {
  return `${API_BASE}${path.startsWith("/") ? path : `/${path}`}`;
}

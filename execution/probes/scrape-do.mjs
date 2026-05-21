import { env } from "./_env.mjs";

export async function probeScrapeDo() {
  const key = env.SCRAPE_DO_API_KEY;
  if (!key || key.includes("YOUR_")) {
    return { ok: false, error: "SCRAPE_DO_API_KEY missing in server/.env" };
  }
  const params = new URLSearchParams({
    token: key,
    url: "https://httpbin.org/anything",
  });
  try {
    const res = await fetch(`https://api.scrape.do/?${params}`, { signal: AbortSignal.timeout(45000) });
    const body = await res.text();
    return {
      ok: res.status === 200,
      status: res.status,
      sample_bytes: body.length,
      error: res.status === 200 ? null : `HTTP ${res.status}`,
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await probeScrapeDo();
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}

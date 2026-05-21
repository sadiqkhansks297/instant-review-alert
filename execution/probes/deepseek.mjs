import { env } from "./_env.mjs";

export async function probeDeepSeek() {
  const key = env.DEEPSEEK_API_KEY;
  if (!key || key.includes("YOUR_")) {
    return { ok: false, error: "DEEPSEEK_API_KEY missing in server/.env" };
  }
  try {
    const res = await fetch("https://api.deepseek.com/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "deepseek-chat",
        messages: [{ role: "user", content: 'Reply with JSON only: {"ping":true}' }],
        max_tokens: 16,
        response_format: { type: "json_object" },
      }),
      signal: AbortSignal.timeout(60000),
    });
    const data = await res.json().catch(() => ({}));
    const content = data?.choices?.[0]?.message?.content;
    return {
      ok: res.ok && Boolean(content),
      status: res.status,
      model: data?.model ?? "deepseek-chat",
      sample: typeof content === "string" ? content.slice(0, 80) : null,
      error: res.ok ? null : data?.error?.message || `HTTP ${res.status}`,
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const r = await probeDeepSeek();
  console.log(JSON.stringify(r, null, 2));
  process.exit(r.ok ? 0 : 1);
}

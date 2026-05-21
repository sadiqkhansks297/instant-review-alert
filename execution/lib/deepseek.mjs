import { getEnv } from "./env.mjs";

/** Strip markdown fences and salvage the outermost JSON object. */
export function parseJsonLoose(raw) {
  if (!raw?.trim()) return null;
  let s = raw.trim();
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) s = fenced[1].trim();
  try {
    return JSON.parse(s);
  } catch {
    const start = s.indexOf("{");
    const end = s.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(s.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

export async function callDeepSeek(system, user, { maxTokens = 2048 } = {}) {
  const key = getEnv().DEEPSEEK_API_KEY;
  if (!key) throw new Error("DEEPSEEK_API_KEY missing");

  const res = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "deepseek-chat",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      response_format: { type: "json_object" },
      temperature: 0.15,
      max_tokens: maxTokens,
    }),
    signal: AbortSignal.timeout(90000),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error?.message || `DeepSeek HTTP ${res.status}`);
  }

  const raw = data.choices?.[0]?.message?.content ?? "{}";
  const parsed = parseJsonLoose(raw);
  if (!parsed) throw new Error("DeepSeek returned invalid JSON");

  return {
    data: parsed,
    tokens_in: data.usage?.prompt_tokens ?? 0,
    tokens_out: data.usage?.completion_tokens ?? 0,
  };
}

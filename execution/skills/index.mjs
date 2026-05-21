import { runSkill } from "./run-skill.mjs";

const SKILLS = {
  extract_themes: (input) =>
    runSkill("extract_themes", input, {
      goal: "Mine short-tail phrase themes from reviews.",
      userTemplate: (c) => `Reviews JSON:\n${c.reviews_json}\n\nReturn JSON: {"themes":[{"phrase":"2-4 words","count":n,"sources":["Google"],"polarity":-1_to_1,"review_ids":["id"]}]}`,
    }),

  detect_emotion: (input) =>
    runSkill("detect_emotion", input, {
      goal: "Per-review emotion scores 0-1.",
      userTemplate: (c) => `Reviews:\n${c.reviews_json}\n\nReturn JSON: {"emotions":[{"review_id":"id","anger":0,"frustration":0,"delight":0,"surprise":0,"neutral":0}]}`,
    }),

  score_authenticity: (input) =>
    runSkill("score_authenticity", input, {
      goal: "Flag suspicious reviews. No legal claims.",
      userTemplate: (c) => `Reviews:\n${c.reviews_json}\n\nReturn JSON: {"scores":[{"review_id":"id","authenticity_score":0_to_1,"reasons":["string"]}]}`,
    }),

  match_taxonomy: (input) =>
    runSkill("match_taxonomy", input, {
      goal: "Bucket reviews into service/product/staff/price/wait/cleanliness/quality.",
      userTemplate: (c) => `Reviews:\n${c.reviews_json}\n\nReturn JSON: {"matches":[{"review_id":"id","categories":["wait"]}]}`,
    }),

  predict_trend: (input, forecast) =>
    runSkill("predict_trend", input, {
      goal: "Write ops-briefing narrative for a rating forecast. Max 240 chars.",
      userTemplate: (c) => `Forecast JSON:\n${JSON.stringify(forecast)}\nThemes:\n${c.memory_themes}\n\nReturn JSON: {"narrative":"string","drivers":[{"phrase":"string","polarity":n,"velocity":n,"evidence_ids":["id"]}],"confidence":0_to_1}`,
      maxTokens: 512,
    }),

  compare_to_history: (input) =>
    runSkill("compare_to_history", input, {
      goal: "Diff current metrics vs baseline memory.",
      userTemplate: (c) => `Baseline:\n${c.memory_baseline}\nReviews:\n${c.reviews_json}\n\nReturn JSON: {"deltas":[{"metric":"avg_stars","delta":n,"direction":"up|down","evidence_ids":["id"]}]}`,
    }),

  detect_anomaly: (input) =>
    runSkill("detect_anomaly", input, {
      goal: "Flag unusual patterns with cited evidence.",
      userTemplate: (c) => `Reviews:\n${c.reviews_json}\nMemory themes:\n${c.memory_themes}\n\nReturn JSON: {"anomalies":[{"kind":"volume_spike","severity":"high","evidence_ids":["id"],"reason":"string"}]}`,
    }),

  forecast_volume: (input, forecast) =>
    runSkill("forecast_volume", input, {
      goal: "Narrative for volume forecast.",
      userTemplate: (c) => `Volume forecast:\n${JSON.stringify(forecast?.volume_spike ?? {})}\n\nReturn JSON: {"narrative":"string","drivers":[],"confidence":0_to_1}`,
      maxTokens: 512,
    }),

  score_risk: (input, riskScore) =>
    runSkill("score_risk", input, {
      goal: "Explain risk score with cited factors.",
      userTemplate: (c) => `Deterministic risk_score: ${riskScore}\nReviews:\n${c.reviews_json}\n\nReturn JSON: {"risk_score":${riskScore},"factors":[{"name":"string","weight":n,"evidence_ids":["id"]}],"evidence_ids":["id"]}`,
    }),

  extract_entities: (input) =>
    runSkill("extract_entities", input, {
      goal: "Extract staff/menu/competitor names mentioned in reviews.",
      userTemplate: (c) => `Reviews:\n${c.reviews_json}\n\nReturn JSON: {"entities":[{"kind":"staff|menu|competitor","value":"name","sentiment":-1_to_1,"review_ids":["id"]}]}`,
    }),

  suggest_reply: (input) =>
    runSkill("suggest_reply", input, {
      goal: "Draft owner replies for negative reviews. First name only.",
      userTemplate: (c) => `Reviews:\n${c.reviews_json}\n\nReturn JSON: {"replies":[{"review_id":"id","tone":"empathetic","draft":"string"}]}`,
    }),

  growth_actions: (input, themes = []) =>
    runSkill("growth_actions", input, {
      goal: "Owner-facing short-phrase actions to improve the business. 2-6 words each, plain English, imperative voice. Cite review_ids that justify each action.",
      userTemplate: (c) => `Reviews:\n${c.reviews_json}\nTop themes:\n${JSON.stringify(themes.slice(0, 15))}\n\nReturn JSON: {"actions":[{"phrase":"2-6 words like 'Train cashiers on tone'","kind":"fix|amplify|investigate","priority":"high|med|low","reason":"<=80 chars","review_ids":["id"]}]}`,
      maxTokens: 700,
    }),
};

export function getSkill(name) {
  const fn = SKILLS[name];
  if (!fn) throw new Error(`Unknown skill: ${name}`);
  return fn;
}

export const SKILL_NAMES = Object.keys(SKILLS);

import { callDeepSeek } from "../lib/deepseek.mjs";
import { guardSkillOutput, validReviewIds } from "../agent/citation-guard.mjs";
import { buildContext, systemPreamble } from "./_prompt.mjs";

export async function runSkill(name, input, { goal, userTemplate, maxTokens = 2048 }) {
  const ctx = buildContext(input);
  const system = systemPreamble(ctx, goal);
  const user = userTemplate(ctx);
  const { data, tokens_in, tokens_out } = await callDeepSeek(system, user, { maxTokens });
  const validIds = validReviewIds(input.reviews_batch);
  const { output, dropped_uncited } = guardSkillOutput(name, data, validIds);
  return {
    skill: name,
    output,
    tokens_in,
    tokens_out,
    dropped_uncited,
    cited_ids: [...validIds].filter((id) => JSON.stringify(output).includes(id)),
  };
}

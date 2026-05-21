# SOP — Skill: `growth_actions`

## Purpose

Owner-facing short-phrase actions that tell the local business **what to do** based on the mined reviews. Not narratives, not alerts — imperative 2–6 word phrases the owner can execute on Monday morning.

## Examples

| Phrase | Kind | Priority |
|--------|------|----------|
| `Train cashiers on tone` | fix | high |
| `Promote 30-min service` | amplify | med |
| `Investigate weekend wait times` | investigate | high |
| `Reply to all 1-star this week` | fix | high |
| `Highlight free parking` | amplify | low |

## Input

System prompt: business context + memory + top 15 themes from `extract_themes`.

## Output (JSON)

```jsonc
{
  "actions": [
    {
      "phrase": "Train cashiers on tone",
      "kind": "fix|amplify|investigate",
      "priority": "high|med|low",
      "reason": "<=80 char justification",
      "review_ids": ["valid_review_id_from_batch"]
    }
  ]
}
```

## Guards

- `review_ids` MUST cite reviews from the input batch — citation guard drops uncited actions
- Phrase length ≤ 6 words (post-validate truncates)
- No legal claims, no PII, no marketing fluff

## Wiring

- Skill runs only when `skillsEnabled=true` and `DEEPSEEK_API_KEY` is set
- Output stored in `tickOut.growth_actions[]`
- UI: `src/components/app/GrowthActionsStrip.tsx` renders as horizontal cards above the dashboard

/**
 * Drops LLM claims whose review_id citations are not in the input batch.
 */

export function validReviewIds(reviews) {
  return new Set(reviews.map((r) => String(r.id)));
}

export function filterByReviewIds(items, validIds, idField = "review_id") {
  if (!Array.isArray(items)) return { kept: [], dropped: 0 };
  const kept = [];
  let dropped = 0;
  for (const item of items) {
    const rid = item?.[idField];
    if (rid && validIds.has(String(rid))) {
      kept.push(item);
    } else if (Array.isArray(item?.review_ids)) {
      const cited = item.review_ids.filter((id) => validIds.has(String(id)));
      if (cited.length) {
        kept.push({ ...item, review_ids: cited });
      } else {
        dropped++;
      }
    } else if (Array.isArray(item?.evidence_ids)) {
      const cited = item.evidence_ids.filter((id) => validIds.has(String(id)));
      if (cited.length) {
        kept.push({ ...item, evidence_ids: cited });
      } else {
        dropped++;
      }
    } else {
      dropped++;
    }
  }
  return { kept, dropped };
}

export function guardSkillOutput(skillName, output, validIds) {
  const dropped = { total: 0 };
  const out = { ...output };

  const arrayKeys = {
    extract_themes: ["themes"],
    detect_emotion: ["emotions"],
    score_authenticity: ["scores"],
    match_taxonomy: ["matches"],
    detect_anomaly: ["anomalies"],
    extract_entities: ["entities"],
    suggest_reply: ["replies"],
    compare_to_history: ["deltas"],
    growth_actions: ["actions"],
  };

  const key = arrayKeys[skillName];
  if (key) {
    for (const k of key) {
      if (!out[k]) continue;
      const arrayIdKey = ["themes", "actions"].includes(k) ? "review_ids" : "review_id";
      const { kept, dropped: d } = filterByReviewIds(out[k], validIds, arrayIdKey);
      out[k] = kept;
      dropped.total += d;
    }
  }

  if (out.drivers) {
    const { kept, dropped: d } = filterByReviewIds(out.drivers, validIds, "evidence_ids");
    out.drivers = kept;
    dropped.total += d;
  }

  if (out.factors) {
    const { kept, dropped: d } = filterByReviewIds(out.factors, validIds, "evidence_ids");
    out.factors = kept;
    dropped.total += d;
  }

  if (out.evidence_ids) {
    out.evidence_ids = out.evidence_ids.filter((id) => validIds.has(String(id)));
  }

  return { output: out, dropped_uncited: dropped.total };
}

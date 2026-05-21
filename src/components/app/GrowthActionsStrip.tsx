import { TrendingUp, Wrench, Megaphone, Search } from "lucide-react";

export type GrowthAction = {
  phrase: string;
  kind?: "fix" | "amplify" | "investigate" | string;
  priority?: "high" | "med" | "low" | string;
  reason?: string;
  review_ids?: string[];
};

const KIND_ICON: Record<string, typeof Wrench> = {
  fix: Wrench,
  amplify: Megaphone,
  investigate: Search,
};

const PRIORITY_RANK: Record<string, number> = { high: 0, med: 1, low: 2 };

export function GrowthActionsStrip({ actions }: { actions: GrowthAction[] }) {
  if (!actions.length) return null;
  const sorted = [...actions].sort(
    (a, b) => (PRIORITY_RANK[a.priority ?? "med"] ?? 1) - (PRIORITY_RANK[b.priority ?? "med"] ?? 1),
  );

  return (
    <section className="space-y-3">
      <h3 className="ss-mono flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.2em] text-[var(--ss-ink)]">
        <TrendingUp className="h-3.5 w-3.5 text-[var(--ss-grape)]" />
        Grow your business · short actions
      </h3>
      <div className="flex gap-3 overflow-x-auto pb-2 pr-1">
        {sorted.map((a, i) => {
          const Icon = KIND_ICON[a.kind ?? "fix"] ?? Wrench;
          return (
            <article
              key={i}
              className="ss-card ss-stagger min-w-[240px] max-w-[280px] shrink-0 p-4"
              style={{ "--i": i } as React.CSSProperties}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[.14em] text-[var(--ss-grape)]">
                  <Icon className="h-3 w-3" />
                  {a.kind ?? "fix"}
                </span>
                <span
                  className={`ss-mono rounded-full px-2 py-0.5 text-[9px] font-semibold uppercase ${
                    a.priority === "high"
                      ? "bg-red-50 text-red-700"
                      : a.priority === "low"
                        ? "bg-[var(--ss-soft)] text-[var(--ss-mute)]"
                        : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {a.priority ?? "med"}
                </span>
              </div>
              <p className="ss-serif mt-2 text-[18px] leading-snug text-[var(--ss-ink)]">{a.phrase}</p>
              {a.reason && (
                <p className="mt-2 text-[11px] text-[var(--ss-ink-2)]">{a.reason}</p>
              )}
              {a.review_ids && a.review_ids.length > 0 && (
                <p className="ss-mono mt-2 text-[9px] text-[var(--ss-mute)]">
                  cited {a.review_ids.length} review{a.review_ids.length === 1 ? "" : "s"}
                </p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

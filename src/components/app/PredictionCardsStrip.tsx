import { TrendingDown, Zap } from "lucide-react";

export type PredictionCard = {
  id: string;
  kind: string;
  made_at?: string;
  horizon_days?: number;
  confidence?: number;
  lead_time_days?: number;
  narrative?: string;
  status?: string;
  recovery_action?: string;
  drivers?: { phrase: string; polarity?: number; velocity?: number }[];
};

const KIND_LABEL: Record<string, string> = {
  rating_dip: "Rating dip",
  topic_surge: "Topic surge",
  volume_spike: "Volume spike",
  competitor_mention: "Competitor",
  anomaly: "Crisis pressure",
};

export function PredictionCardsStrip({ cards }: { cards: PredictionCard[] }) {
  if (!cards.length) return null;

  return (
    <section className="space-y-3">
      <h3 className="ss-mono flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.2em] text-[var(--ss-ink)]">
        <TrendingDown className="h-3.5 w-3.5 text-[var(--ss-grape)]" />
        Crisis predictions · 7d horizon
      </h3>
      <div className="flex gap-3 overflow-x-auto pb-2 pr-1">
        {cards.map((c, i) => (
          <article
            key={c.id}
            className="ss-card ss-stagger min-w-[280px] max-w-[320px] shrink-0 p-4"
            style={{ "--i": i } as React.CSSProperties}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="ss-mono text-[10px] font-bold uppercase tracking-[.14em] text-[var(--ss-grape)]">
                {KIND_LABEL[c.kind] ?? c.kind}
              </span>
              <span className="ss-mono rounded-full bg-[var(--ss-soft)] px-2 py-0.5 text-[9px] font-semibold uppercase text-[var(--ss-mute)]">
                {c.status ?? "open"}
              </span>
            </div>
            <p className="mt-2 text-[13px] leading-snug text-[var(--ss-ink)]">{c.narrative}</p>
            {c.drivers?.[0] && (
              <p className="ss-mono mt-2 text-[10px] text-[var(--ss-grape)]">
                <Zap className="mr-1 inline h-3 w-3" />
                {c.drivers[0].phrase}
                {c.drivers[0].velocity != null ? ` · +${Math.round(c.drivers[0].velocity * 100)}% w/w` : ""}
              </p>
            )}
            <div className="ss-mono mt-3 flex flex-wrap gap-2 text-[9px] text-[var(--ss-mute)]">
              <span>conf {(c.confidence ?? 0).toFixed(2)}</span>
              <span>·</span>
              <span>{c.lead_time_days ?? c.horizon_days ?? 7}d lead</span>
            </div>
            {c.recovery_action && (
              <p className="mt-2 border-t ss-rule pt-2 text-[11px] text-[var(--ss-ink-2)]">{c.recovery_action}</p>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

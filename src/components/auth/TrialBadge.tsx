import { trialDayNumber, trialDaysRemaining } from "@/lib/trial";
import type { Profile } from "@/lib/trial";

type TrialBadgeProps = {
  profile: Profile | null;
  variant?: "inline" | "hero";
};

export function TrialBadge({ profile, variant = "inline" }: TrialBadgeProps) {
  if (!profile?.trial_started_at) {
    return (
      <span className="ss-mono inline-flex items-center gap-2 rounded-full border ss-rule-2 bg-[var(--ss-soft)] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--ss-grape)]">
        7-day free trial
      </span>
    );
  }

  const remaining = trialDaysRemaining(profile.trial_started_at);
  const day = trialDayNumber(profile.trial_started_at);

  if (variant === "hero") {
    return (
      <div className="ss-sheen relative inline-flex flex-col gap-2 rounded-2xl border ss-rule-2 bg-[var(--ss-soft)] px-5 py-4 text-left">
        <span className="ss-mono text-[10px] font-semibold uppercase tracking-[.2em] text-[var(--ss-grape)]">
          7-day free trial
        </span>
        <span className="ss-serif text-2xl text-[var(--ss-ink)]">
          Day <span key={day} style={{ animation: "ss-counter-roll .4s ease-out" }}>{day}</span> of 7
        </span>
        <div className="h-1.5 overflow-hidden rounded-full bg-white">
          <div
            className="h-full rounded-full bg-[var(--ss-grape)]"
            style={{ width: `${(day / 7) * 100}%`, animation: "ss-fill .8s cubic-bezier(.2,.8,.2,1) forwards" }}
          />
        </div>
        <span className="ss-mono text-[10px] text-[var(--ss-mute)]">{remaining} days left · no credit card</span>
      </div>
    );
  }

  return (
    <span className="ss-mono ss-glow-pulse inline-flex items-center gap-2 rounded-full border border-[var(--ss-line-2)] bg-[var(--ss-soft)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--ss-grape)]">
      Trial · {remaining}d left
    </span>
  );
}

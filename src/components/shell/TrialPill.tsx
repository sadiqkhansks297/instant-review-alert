import { trialDayNumber, trialDaysRemaining } from "@/lib/trial";
import type { Profile } from "@/lib/trial";

export function TrialPill({ profile }: { profile: Profile | null }) {
  if (!profile?.trial_started_at) return null;
  const remaining = trialDaysRemaining(profile.trial_started_at);
  const day = trialDayNumber(profile.trial_started_at);

  return (
    <span className="ss-mono hidden items-center gap-2 rounded-full border ss-rule-2 bg-[var(--ss-soft)] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--ss-grape)] sm:inline-flex">
      <span key={day} style={{ animation: "ss-counter-roll .35s ease-out" }}>
        Day {day}/7
      </span>
      <span className="text-[var(--ss-mute)]">·</span>
      <span>{remaining}d left</span>
    </span>
  );
}

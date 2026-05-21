export type Profile = {
  id: string;
  email: string | null;
  full_name: string | null;
  trial_started_at: string;
  plan: string;
  created_at?: string;
};

const TRIAL_DAYS = 7;

export function trialDaysRemaining(trialStartedAt: string, now = Date.now()): number {
  const start = new Date(trialStartedAt).getTime();
  const elapsed = Math.floor((now - start) / (1000 * 60 * 60 * 24));
  return Math.max(0, TRIAL_DAYS - elapsed);
}

export function trialDayNumber(trialStartedAt: string, now = Date.now()): number {
  const remaining = trialDaysRemaining(trialStartedAt, now);
  return Math.min(TRIAL_DAYS, TRIAL_DAYS - remaining + 1);
}

export function trialProgressPercent(trialStartedAt: string, now = Date.now()): number {
  const day = trialDayNumber(trialStartedAt, now);
  return Math.min(100, Math.round((day / TRIAL_DAYS) * 100));
}

export function isTrialActive(profile: Profile | null): boolean {
  if (!profile) return false;
  if (profile.plan !== "trial") return true;
  return trialDaysRemaining(profile.trial_started_at) > 0;
}

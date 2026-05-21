import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { SalesSigHeader } from "./SalesSigHeader";
import { TrialPill } from "./TrialPill";
import { useAuth } from "@/hooks/useAuth";
import { trialDayNumber } from "@/lib/trial";

type AppShellProps = {
  children: React.ReactNode;
  liveLabel?: string;
};

export function AppShell({ children, liveLabel = "Review monitor live" }: AppShellProps) {
  const { user, profile, signOut, loading } = useAuth();
  const [welcome, setWelcome] = useState(true);

  useEffect(() => {
    const id = setTimeout(() => setWelcome(false), 3200);
    return () => clearTimeout(id);
  }, []);

  const firstName = profile?.full_name?.split(" ")[0] || user?.email?.split("@")[0] || "there";
  const trialDay = profile?.trial_started_at ? trialDayNumber(profile.trial_started_at) : 1;

  return (
    <div className="ss-page ss-aurora-bg min-h-screen">
      <SalesSigHeader
        liveLabel={liveLabel}
        rightSlot={
          <div className="flex items-center gap-2 sm:gap-3">
            <TrialPill profile={profile} />
            {!loading && user ? (
              <>
                <span className="hidden max-w-[140px] truncate text-[12px] font-medium text-[var(--ss-ink-2)] sm:inline">
                  {user.email}
                </span>
                <button type="button" onClick={() => signOut()} className="ss-btn-ghost text-[12px]">
                  Log out
                </button>
              </>
            ) : (
              <Link to="/login" className="ss-btn-ghost">
                Log in
              </Link>
            )}
          </div>
        }
      />

      {welcome && profile && (
        <div
          className="border-b ss-rule bg-[var(--ss-soft)]/80 px-5 py-3 text-center text-[13px] text-[var(--ss-ink-2)] sm:px-8"
          style={{ animation: "ss-stagger-rise .5s ease-out both" }}
        >
          Welcome, <span className="font-semibold text-[var(--ss-ink)]">{firstName}</span>. Trial day{" "}
          <span className="font-semibold text-[var(--ss-grape)]">{trialDay}</span> of 7 — your monitor is ready.
        </div>
      )}

      {children}
    </div>
  );
}

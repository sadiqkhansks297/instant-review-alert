import { Link } from "@tanstack/react-router";
import { LivePulse } from "./LivePulse";

type SalesSigHeaderProps = {
  liveLabel?: string;
  rightSlot?: React.ReactNode;
};

export function SalesSigHeader({ liveLabel, rightSlot }: SalesSigHeaderProps) {
  return (
    <header className="sticky top-0 z-50 border-b ss-rule bg-white">
      <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-5 py-4 sm:px-8">
        <Link to="/" className="ss-serif flex items-center text-[18px] tracking-tight text-[var(--ss-ink)] no-underline">
          SalesSig
        </Link>
        <nav className="hidden items-center gap-9 text-[13px] font-medium text-[var(--ss-ink-2)] md:flex">
          <Link to="/" className="hover:text-[var(--ss-grape)]">
            Home
          </Link>
          <Link to="/app" className="hover:text-[var(--ss-grape)]">
            Analytics
          </Link>
          <Link to="/login" className="hover:text-[var(--ss-grape)]">
            Log in
          </Link>
        </nav>
        <div className="flex items-center gap-3">
          {liveLabel ? <LivePulse label={liveLabel} /> : null}
          {rightSlot}
        </div>
      </div>
    </header>
  );
}

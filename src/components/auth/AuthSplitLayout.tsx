import { Link } from "@tanstack/react-router";
import logoUrl from "@/assets/logo.jpg";
import { AuthPreviewPanel } from "./AuthPreviewPanel";

type AuthSplitLayoutProps = {
  eyebrow: string;
  title: React.ReactNode;
  subtitle: string;
  children: React.ReactNode;
  footer: React.ReactNode;
};

export function AuthSplitLayout({ eyebrow, title, subtitle, children, footer }: AuthSplitLayoutProps) {
  return (
    <div className="ss-page ss-aurora-bg min-h-screen">
      <div className="mx-auto grid min-h-screen max-w-[1240px] lg:grid-cols-2">
        <div className="relative flex flex-col border-b ss-rule px-5 py-8 sm:px-10 lg:border-b-0 lg:border-r lg:py-12">
          <Link to="/" className="mb-10 inline-flex items-center gap-2">
            <img src={logoUrl} alt="SalesSig" className="h-8 w-auto" />
          </Link>

          <div className="ss-tilt-in mx-auto w-full max-w-md flex-1">
            <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[.22em] text-[var(--ss-grape)]">
              <span className="h-px w-8 bg-[var(--ss-grape)]" />
              {eyebrow}
            </div>
            <h1 className="ss-serif mt-6 text-[40px] leading-[0.95] text-[var(--ss-ink)] sm:text-[48px]">{title}</h1>
            <p className="mt-4 text-[16px] leading-[1.6] text-[var(--ss-ink-2)]">{subtitle}</p>
            <div className="mt-8">{children}</div>
            <div className="mt-6">{footer}</div>
          </div>
        </div>

        <div className="hidden bg-[var(--ss-soft)]/40 lg:block">
          <AuthPreviewPanel />
        </div>
      </div>
    </div>
  );
}

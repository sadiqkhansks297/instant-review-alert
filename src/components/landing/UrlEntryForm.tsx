import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Link2, Plus, Radar, X, ArrowRight } from "lucide-react";
import { classifyUrl, platformBadge } from "@/lib/classify-url";

const MAX_URLS = 3;

const PLATFORM_STYLE: Record<string, string> = {
  trustpilot: "bg-emerald-50 text-emerald-800 border-emerald-200",
  yelp: "bg-red-50 text-red-800 border-red-200",
  google_maps: "bg-blue-50 text-blue-800 border-blue-200",
  bbb: "bg-sky-50 text-sky-800 border-sky-200",
  tripadvisor: "bg-lime-50 text-lime-800 border-lime-200",
  reddit: "bg-orange-50 text-orange-800 border-orange-200",
  facebook: "bg-indigo-50 text-indigo-800 border-indigo-200",
  opentable: "bg-violet-50 text-violet-800 border-violet-200",
};

function badgeClass(platform: string) {
  return PLATFORM_STYLE[platform] ?? "bg-[var(--ss-soft)] text-[var(--ss-grape)] border-[var(--ss-line)]";
}

export function UrlEntryForm() {
  const navigate = useNavigate();
  const [urls, setUrls] = useState(["", "", ""]);
  const [activeCount, setActiveCount] = useState(1);

  function updateUrl(i: number, v: string) {
    const next = [...urls];
    next[i] = v;
    setUrls(next);
  }

  function addSlot() {
    if (activeCount < MAX_URLS) setActiveCount((c) => c + 1);
  }

  function removeSlot(i: number) {
    if (activeCount <= 1) return;
    const next = urls.filter((_, idx) => idx !== i);
    while (next.length < MAX_URLS) next.push("");
    setUrls(next);
    setActiveCount((c) => c - 1);
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const filled = urls.slice(0, activeCount).map((u) => u.trim()).filter(Boolean);
    if (filled.length === 0) return;
    navigate({ to: "/app", search: { urls: filled } });
  }

  const canSubmit = urls.slice(0, activeCount).some((u) => u.trim().length > 8);

  return (
    <div className="mt-9 w-full max-w-xl">
      <div className="rounded-2xl border ss-rule bg-white/90 p-5 shadow-[var(--ss-shadow)] backdrop-blur-sm sm:p-6">
        <p className="ss-mono text-[10px] font-semibold uppercase tracking-[.2em] text-[var(--ss-grape)]">
          Start here · no signup
        </p>
        <p className="mt-2 text-[14px] leading-relaxed text-[var(--ss-ink-2)]">
          Paste direct review page links — we extract every pattern, trend, and blind spot from the text.
        </p>

        <form onSubmit={submit} className="mt-5 space-y-3">
          {urls.slice(0, activeCount).map((url, i) => {
            const classified = url.trim().length > 12 ? classifyUrl(url) : null;
            return (
              <div key={i} className="space-y-1.5">
                <label className="ss-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--ss-mute)]">
                  Review URL {activeCount > 1 ? i + 1 : ""}
                </label>
                <div className="flex items-center gap-2 rounded-xl border ss-rule bg-[var(--ss-bg)] px-3 py-2.5 transition focus-within:border-[var(--ss-grape)] focus-within:ring-2 focus-within:ring-[var(--ss-grape)]/15">
                  <Link2 className="h-4 w-4 shrink-0 text-[var(--ss-mute)]" />
                  <input
                    value={url}
                    onChange={(e) => updateUrl(i, e.target.value)}
                    placeholder={
                      i === 0
                        ? "https://www.trustpilot.com/review/yourbrand.com"
                        : "Optional: Yelp, Google Maps, BBB…"
                    }
                    className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-[var(--ss-mute)]/70"
                    required={i === 0}
                  />
                  {classified && (
                    <span
                      className={`ss-mono shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase ${badgeClass(classified.platform)}`}
                    >
                      {platformBadge(classified.platform)}
                    </span>
                  )}
                  {activeCount > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSlot(i)}
                      className="shrink-0 rounded-full p-1 text-[var(--ss-mute)] hover:bg-white hover:text-[var(--ss-ink)]"
                      aria-label="Remove URL"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {activeCount < MAX_URLS && (
            <button
              type="button"
              onClick={addSlot}
              className="ss-mono flex w-full items-center justify-center gap-2 rounded-xl border border-dashed ss-rule-2 py-2.5 text-[11px] font-semibold uppercase tracking-wide text-[var(--ss-grape)] transition hover:border-[var(--ss-grape)] hover:bg-[var(--ss-soft)]"
            >
              <Plus className="h-4 w-4" />
              Add optional link ({activeCount}/{MAX_URLS})
            </button>
          )}

          <button
            type="submit"
            disabled={!canSubmit}
            className="group relative mt-1 flex w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-[var(--ss-ink)] px-6 py-3.5 text-[14px] font-semibold text-white shadow-[var(--ss-shadow)] transition hover:bg-[var(--ss-grape)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Radar className="h-4 w-4" style={{ animation: "ss-radar 10s linear infinite" }} />
            Analyze reviews
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </button>
        </form>
      </div>

      <p className="ss-mono mt-3 text-center text-[10px] text-[var(--ss-mute)] sm:text-left">
        Google Maps · Yelp · Trustpilot · BBB · Tripadvisor · ~90s first run · cached 24h
      </p>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  Radar,
  TrendingUp,
  TrendingDown,
  Sparkles,
  ExternalLink,
  X,
  BarChart3,
  Lightbulb,
  ChevronRight,
  RefreshCw,
  Clock,
  FileSearch,
  CheckCircle2,
} from "lucide-react";
import { apiUrl } from "@/lib/api";
import { UrlEntryForm } from "@/components/landing/UrlEntryForm";

type Pattern = {
  id: string;
  headline: string;
  context: string;
  metric: string;
  owner_takeaway: string;
  confidence: number;
  time_window?: string;
  evidence_ids: string[];
};

type Review = {
  id: string;
  source: string;
  stars: number;
  text: string;
  reviewer_name?: string | null;
  scraped_at: string;
};

type AnalyzeReport = {
  urls: string[];
  review_count: number;
  pattern_count: number;
  predictive_sentiment_trends: Pattern[];
  emerging_positive_clusters: Pattern[];
  emerging_negative_spikes: Pattern[];
  reviews: Review[];
  cached?: boolean;
  generated_at?: string;
  scrape_meta?: { url: string; label: string; ok: boolean; count: number; error?: string }[];
};

const LOADING_STEPS = [
  { label: "Scraping live data indices", detail: "Pulling review text, stars, and dates from your URLs" },
  { label: "Parsing hidden review patterns", detail: "Grouping timelines and sentiment velocity" },
  { label: "Detecting temporal anomalies", detail: "Finding spikes, clusters, and operational blind spots" },
  { label: "Synthesizing operational insights", detail: "Generating cited analytics for your dashboard" },
];

type Phase = "intake" | "loading" | "dashboard";

const ACCENT = {
  predictive: {
    border: "border-blue-200/80",
    bg: "bg-gradient-to-br from-blue-50/80 to-white",
    icon: "text-blue-600",
    bar: "bg-blue-500",
    strip: "from-blue-600/10 to-transparent",
  },
  positive: {
    border: "border-emerald-200/80",
    bg: "bg-gradient-to-br from-emerald-50/80 to-white",
    icon: "text-emerald-600",
    bar: "bg-emerald-500",
    strip: "from-emerald-600/10 to-transparent",
  },
  negative: {
    border: "border-red-200/80",
    bg: "bg-gradient-to-br from-red-50/80 to-white",
    icon: "text-red-600",
    bar: "bg-red-500",
    strip: "from-red-600/10 to-transparent",
  },
} as const;

function Stars({ n }: { n: number }) {
  return (
    <span className="text-amber-500 text-[12px]" aria-label={`${n} stars`}>
      {"★".repeat(n)}
      <span className="text-[var(--ss-soft)]">{"★".repeat(5 - n)}</span>
    </span>
  );
}

function ConfidenceBar({ value }: { value: number }) {
  const pct = Math.round(value * 100);
  return (
    <div className="flex items-center gap-2">
      <div className="h-1 flex-1 overflow-hidden rounded-full bg-[var(--ss-soft)]">
        <div
          className="h-full rounded-full bg-[var(--ss-grape)] transition-all"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="ss-mono text-[9px] font-semibold text-[var(--ss-mute)]">{pct}%</span>
    </div>
  );
}

function PatternCard({
  pattern,
  accent,
  index,
  onEvidence,
}: {
  pattern: Pattern;
  accent: keyof typeof ACCENT;
  index: number;
  onEvidence: (ids: string[]) => void;
}) {
  const a = ACCENT[accent];
  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index * 0.03, 0.4) }}
      className={`group relative overflow-hidden rounded-xl border p-4 ${a.border} ${a.bg}`}
    >
      <div className={`pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b ${a.strip}`} />
      <div className="relative">
        <div className="flex items-start justify-between gap-2">
          <h4 className="pr-2 text-[15px] font-semibold leading-snug text-[var(--ss-ink)]">
            {pattern.headline}
          </h4>
          {pattern.time_window && (
            <span className="ss-mono shrink-0 rounded-full border ss-rule-2 bg-white/80 px-2 py-0.5 text-[8px] font-semibold uppercase tracking-wide text-[var(--ss-mute)]">
              {pattern.time_window}
            </span>
          )}
        </div>
        <p className="mt-2.5 text-[13px] leading-relaxed text-[var(--ss-ink-2)]">{pattern.context}</p>
        <div className="mt-3 flex items-start gap-2 rounded-lg border ss-rule-2 bg-white/60 px-3 py-2">
          <BarChart3 className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${a.icon}`} />
          <p className="text-[12px] font-medium text-[var(--ss-ink)]">{pattern.metric}</p>
        </div>
        <div className="mt-2 flex items-start gap-2 text-[12px] text-[var(--ss-ink-2)]">
          <Lightbulb className={`mt-0.5 h-3.5 w-3.5 shrink-0 ${a.icon}`} />
          <p>{pattern.owner_takeaway}</p>
        </div>
        <div className="mt-3">
          <ConfidenceBar value={pattern.confidence} />
        </div>
        <button
          type="button"
          onClick={() => onEvidence(pattern.evidence_ids)}
          className="ss-mono mt-3 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--ss-grape)] opacity-80 transition group-hover:opacity-100 hover:underline"
        >
          View {pattern.evidence_ids.length} cited review
          {pattern.evidence_ids.length !== 1 ? "s" : ""}
          <ChevronRight className="h-3 w-3" />
        </button>
      </div>
    </motion.article>
  );
}

function PatternStrip({
  title,
  subtitle,
  icon: Icon,
  patterns,
  accent,
  onEvidence,
}: {
  title: string;
  subtitle: string;
  icon: typeof TrendingUp;
  patterns: Pattern[];
  accent: keyof typeof ACCENT;
  onEvidence: (ids: string[]) => void;
}) {
  const a = ACCENT[accent];
  return (
    <section className="space-y-4">
      <div className={`rounded-xl border p-4 ${a.border} bg-gradient-to-r ${a.strip}`}>
        <div className="flex flex-wrap items-center gap-3">
          <div className={`flex h-10 w-10 items-center justify-center rounded-xl border bg-white ${a.border}`}>
            <Icon className={`h-5 w-5 ${a.icon}`} />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="ss-mono text-[11px] font-semibold uppercase tracking-[.18em] text-[var(--ss-ink)]">
              {title}
            </h3>
            <p className="mt-1 text-[13px] text-[var(--ss-mute)]">{subtitle}</p>
          </div>
          <span className="ss-mono rounded-full border bg-white px-3 py-1 text-[11px] font-bold text-[var(--ss-grape)]">
            {patterns.length} insights
          </span>
        </div>
      </div>
      {patterns.length === 0 ? (
        <p className="rounded-xl border border-dashed ss-rule-2 px-4 py-8 text-center text-sm text-[var(--ss-mute)]">
          No patterns in this category for this sample — try adding another review URL.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {patterns.map((p, i) => (
            <PatternCard key={p.id} pattern={p} accent={accent} index={i} onEvidence={onEvidence} />
          ))}
        </div>
      )}
    </section>
  );
}

function shortenUrl(u: string) {
  try {
    const url = new URL(u);
    return url.hostname.replace(/^www\./, "") + url.pathname.slice(0, 28) + (url.pathname.length > 28 ? "…" : "");
  } catch {
    return u.slice(0, 40);
  }
}

export function AnalyticsConsole() {
  const search = useSearch({ from: "/app" });
  const [phase, setPhase] = useState<Phase>(search.urls?.length ? "loading" : "intake");
  const [loadingStep, setLoadingStep] = useState(0);
  const [report, setReport] = useState<AnalyzeReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [evidenceIds, setEvidenceIds] = useState<string[] | null>(null);
  const [showSignup, setShowSignup] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const lastKeyRef = useRef<string | null>(null);

  const evidenceReviews = useMemo(
    () => report?.reviews.filter((r) => evidenceIds?.includes(r.id)) ?? [],
    [report, evidenceIds],
  );

  const avgStars = useMemo(() => {
    if (!report?.reviews?.length) return null;
    const s = report.reviews.reduce((a, r) => a + r.stars, 0) / report.reviews.length;
    return Math.round(s * 10) / 10;
  }, [report]);

  async function runAnalyze(targetUrls: string[], signal: AbortSignal) {
    setPhase("loading");
    setError(null);
    setReport(null);
    setShowSignup(false);
    setLoadingStep(0);
    const stepTimer = setInterval(
      () => setLoadingStep((s) => Math.min(s + 1, LOADING_STEPS.length - 1)),
      2200,
    );

    try {
      const res = await fetch(apiUrl("/api/analyze"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ urls: targetUrls }),
        signal,
      });
      const data = await res.json();
      clearInterval(stepTimer);
      if (signal.aborted) return;
      if (!res.ok) throw new Error(data.details || data.error || `HTTP ${res.status}`);
      setReport(data);
      setPhase("dashboard");
      setTimeout(() => {
        if (!signal.aborted) setShowSignup(true);
      }, 10000);
    } catch (e) {
      clearInterval(stepTimer);
      if (signal.aborted || (e instanceof DOMException && e.name === "AbortError")) return;
      setError(e instanceof Error ? e.message : "Analysis failed");
      setPhase("dashboard");
    }
  }

  useEffect(() => {
    const key = search.urls?.join("|") ?? "";
    if (!key) return;
    if (lastKeyRef.current === key && abortRef.current && !abortRef.current.signal.aborted) {
      return;
    }
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    lastKeyRef.current = key;
    runAnalyze(search.urls!, ctrl.signal);
    return () => ctrl.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.urls?.join("|")]);

  return (
    <main className="relative mx-auto max-w-[1240px] px-5 pb-24 pt-8 sm:px-8">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <Link to="/" className="ss-btn-ghost text-[12px]">
          ← Home
        </Link>
        <div className="flex items-center gap-2">
          {phase === "dashboard" && report && (
            <Link
              to="/app"
              className="ss-mono inline-flex items-center gap-1.5 rounded-full border ss-rule-2 bg-white px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--ss-grape)] hover:border-[var(--ss-grape)]"
            >
              <RefreshCw className="h-3 w-3" />
              New analysis
            </Link>
          )}
          <span className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-grape)]">
            Review analytics
          </span>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {phase === "intake" && (
          <motion.div key="intake" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <div className="mx-auto max-w-xl text-center">
              <span className="ss-mono inline-flex rounded-full border ss-rule-2 bg-[var(--ss-soft)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[.2em] text-[var(--ss-grape)]">
                Turn reviews into analytics
              </span>
              <h1 className="ss-serif mt-6 text-4xl tracking-tight text-[var(--ss-ink)] sm:text-5xl">
                Paste URLs. <span className="text-[var(--ss-grape)]">Get patterns.</span>
              </h1>
              <p className="mx-auto mt-4 max-w-md text-[16px] leading-relaxed text-[var(--ss-ink-2)]">
                Predictive trends, hidden wins, and operational failures — mined from real review text, not
                surface ratings.
              </p>
            </div>
            <div className="mx-auto max-w-xl">
              <UrlEntryForm />
            </div>
          </motion.div>
        )}

        {phase === "loading" && (
          <motion.div
            key="load"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mx-auto max-w-lg py-16 sm:py-24"
          >
            <div className="ss-card overflow-hidden p-8 text-center">
              <div
                className="relative mx-auto flex h-24 w-24 items-center justify-center rounded-full border-2 border-[var(--ss-soft)] border-t-[var(--ss-grape)]"
                style={{ animation: "ss-radar-slow 3.5s linear infinite" }}
              >
                <FileSearch className="h-9 w-9 text-[var(--ss-grape)]" />
              </div>
              <p className="ss-mono mt-6 text-[11px] font-semibold uppercase tracking-[.2em] text-[var(--ss-grape)]">
                Analysis in progress
              </p>
              <p className="mt-2 text-lg font-medium text-[var(--ss-ink)]">
                {LOADING_STEPS[loadingStep].label}…
              </p>
              <p className="mt-2 text-[14px] text-[var(--ss-mute)]">{LOADING_STEPS[loadingStep].detail}</p>
              <div className="mt-8 flex justify-center gap-2">
                {LOADING_STEPS.map((_, i) => (
                  <span
                    key={i}
                    className={`h-1.5 w-8 rounded-full transition-colors ${
                      i <= loadingStep ? "bg-[var(--ss-grape)]" : "bg-[var(--ss-soft)]"
                    }`}
                  />
                ))}
              </div>
              <p className="ss-mono mt-6 text-[10px] text-[var(--ss-mute)]">
                Typically ~90 seconds · quality over speed
              </p>
            </div>
          </motion.div>
        )}

        {phase === "dashboard" && (
          <motion.div key="dash" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-10">
            {error && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-900">
                <p className="font-semibold">Analysis could not complete</p>
                <p className="mt-1 text-[13px]">{error}</p>
                <p className="ss-mono mt-3 text-[10px]">
                  Tip: run <code className="rounded bg-white/70 px-1">npm run dev:api</code> then try again.
                </p>
              </div>
            )}

            {report && (
              <>
                <header className="ss-card overflow-hidden">
                  <div className="bg-gradient-to-r from-[var(--ss-grape)]/8 via-transparent to-transparent px-6 py-6 sm:px-8 sm:py-8">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="ss-mono text-[10px] font-semibold uppercase tracking-[.22em] text-[var(--ss-grape)]">
                          Analytics report
                        </p>
                        <h2 className="ss-serif mt-2 text-3xl text-[var(--ss-ink)] sm:text-4xl">
                          Review intelligence
                        </h2>
                        <p className="mt-2 flex flex-wrap items-center gap-2 text-[14px] text-[var(--ss-mute)]">
                          {report.generated_at && (
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {new Date(report.generated_at).toLocaleString()}
                            </span>
                          )}
                          {report.cached && (
                            <span className="ss-mono rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[9px] font-semibold uppercase text-emerald-800">
                              Cached · instant reload
                            </span>
                          )}
                        </p>
                      </div>
                    </div>

                    <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[
                        { label: "Reviews mined", value: report.review_count.toLocaleString() },
                        { label: "Patterns found", value: report.pattern_count.toLocaleString() },
                        { label: "Sources", value: String(report.urls.length) },
                        { label: "Avg rating", value: avgStars != null ? `${avgStars}★` : "—" },
                      ].map(({ label, value }) => (
                        <div
                          key={label}
                          className="rounded-xl border ss-rule-2 bg-white/80 px-4 py-3 backdrop-blur-sm"
                        >
                          <dt className="ss-mono text-[9px] font-semibold uppercase tracking-wide text-[var(--ss-mute)]">
                            {label}
                          </dt>
                          <dd className="ss-serif mt-1 text-2xl text-[var(--ss-ink)]">{value}</dd>
                        </div>
                      ))}
                    </dl>

                    <div className="mt-5 flex flex-wrap gap-2">
                      {report.urls.map((u) => (
                        <a
                          key={u}
                          href={u}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex max-w-full items-center gap-1.5 rounded-full border ss-rule-2 bg-white px-3 py-1.5 text-[11px] font-medium text-[var(--ss-grape)] transition hover:border-[var(--ss-grape)]"
                          title={u}
                        >
                          <ExternalLink className="h-3 w-3 shrink-0" />
                          <span className="truncate">{shortenUrl(u)}</span>
                        </a>
                      ))}
                    </div>

                    {report.scrape_meta && report.scrape_meta.length > 0 && (
                      <div className="mt-5 flex flex-wrap gap-2 border-t ss-rule pt-5">
                        {report.scrape_meta.map((m) => (
                          <span
                            key={m.url}
                            className={`ss-mono inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[9px] font-semibold uppercase ${
                              m.ok
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : "border-amber-200 bg-amber-50 text-amber-800"
                            }`}
                          >
                            {m.ok ? <CheckCircle2 className="h-3 w-3" /> : null}
                            {m.label} · {m.count}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </header>

                <PatternStrip
                  title="Predictive sentiment trends"
                  subtitle="Micro-shifts in language and velocity before star ratings move"
                  icon={TrendingUp}
                  patterns={report.predictive_sentiment_trends}
                  accent="predictive"
                  onEvidence={setEvidenceIds}
                />
                <PatternStrip
                  title="Emerging positive clusters"
                  subtitle="Operational wins your best reviews reveal — easy to miss at scale"
                  icon={Sparkles}
                  patterns={report.emerging_positive_clusters}
                  accent="positive"
                  onEvidence={setEvidenceIds}
                />
                <PatternStrip
                  title="Emerging negative spikes"
                  subtitle="Failure zones: staffing, process gaps, and friction points with cited proof"
                  icon={TrendingDown}
                  patterns={report.emerging_negative_spikes}
                  accent="negative"
                  onEvidence={setEvidenceIds}
                />
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showSignup && report && (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 24 }}
            className="fixed inset-x-4 bottom-6 z-50 mx-auto max-w-md sm:inset-x-auto sm:right-8 sm:mx-0"
          >
            <div className="overflow-hidden rounded-2xl border border-[var(--ss-grape)]/30 bg-white shadow-2xl">
              <div className="h-1 bg-gradient-to-r from-[var(--ss-grape)] via-[var(--ss-grape-2)] to-transparent" />
              <div className="relative p-5 pr-12">
                <button
                  type="button"
                  onClick={() => setShowSignup(false)}
                  className="absolute right-3 top-3 rounded-full p-1 text-[var(--ss-mute)] hover:bg-[var(--ss-soft)]"
                  aria-label="Dismiss"
                >
                  <X className="h-4 w-4" />
                </button>
                <p className="font-semibold text-[var(--ss-ink)]">Save this report</p>
                <p className="mt-1 text-[13px] leading-relaxed text-[var(--ss-mute)]">
                  Create a free account to keep this analysis for 24 hours and re-run the same URLs instantly.
                </p>
                <Link to="/signup" className="ss-btn-primary mt-4 inline-flex text-[13px]">
                  Save report →
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {evidenceIds && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[2px]"
            onClick={() => setEvidenceIds(null)}
          >
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 28, stiffness: 320 }}
              className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="border-b ss-rule px-6 py-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-grape)]">
                      Evidence
                    </p>
                    <h3 className="ss-serif mt-1 text-2xl text-[var(--ss-ink)]">Cited reviews</h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEvidenceIds(null)}
                    className="rounded-full border ss-rule-2 p-2 hover:bg-[var(--ss-soft)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <p className="mt-2 text-[13px] text-[var(--ss-mute)]">
                  {evidenceReviews.length} review{evidenceReviews.length !== 1 ? "s" : ""} backing this insight
                </p>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto px-6 py-4">
                {evidenceReviews.length === 0 ? (
                  <p className="text-sm text-[var(--ss-mute)]">
                    Full review text is not in the cached sample. Re-run analysis for more rows.
                  </p>
                ) : (
                  evidenceReviews.map((r) => (
                    <article
                      key={r.id}
                      className={`rounded-xl border p-4 ${
                        r.stars >= 4
                          ? "border-emerald-200/60 bg-emerald-50/30"
                          : r.stars <= 2
                            ? "border-red-200/60 bg-red-50/30"
                            : "ss-rule bg-[var(--ss-bg)]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="ss-mono text-[10px] font-bold uppercase text-[var(--ss-grape)]">
                          {r.source}
                        </span>
                        <Stars n={r.stars} />
                      </div>
                      <p className="mt-2.5 text-[13px] leading-relaxed text-[var(--ss-ink)]">{r.text}</p>
                      {r.reviewer_name && (
                        <p className="ss-mono mt-2 text-[10px] text-[var(--ss-mute)]">— {r.reviewer_name}</p>
                      )}
                    </article>
                  ))
                )}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

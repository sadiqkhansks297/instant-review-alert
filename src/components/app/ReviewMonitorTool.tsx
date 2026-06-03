import { useEffect, useState } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  Radar,
  Building2,
  AlertTriangle,
  Star,
  Sparkles,
  Bell,
  ThumbsUp,
  ThumbsDown,
  MessageCircle,
} from "lucide-react";
import { apiUrl } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { PredictionCardsStrip, type PredictionCard } from "@/components/app/PredictionCardsStrip";
import { GrowthActionsStrip, type GrowthAction } from "@/components/app/GrowthActionsStrip";
import { useAgentStream } from "@/hooks/useAgentStream";

const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number];

type Phase = "intake" | "loading" | "dashboard";

type Review = {
  id: string;
  source: string;
  stars: number;
  text: string;
  reviewer?: string;
};

type Alert = {
  id?: string;
  severity: string;
  message: string;
  source?: string;
  stars?: number;
  excerpt?: string;
};

type MicroTheme = {
  phrase: string;
  count: number;
  sources?: string[];
};

function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex gap-0.5">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={`h-3 w-3 ${i < n ? "fill-[var(--ss-grape)] text-[var(--ss-grape)]" : "text-[var(--ss-line)]"}`}
        />
      ))}
    </span>
  );
}

type SentimentFilter = "all" | "positive" | "neutral" | "negative";

export function ReviewMonitorTool() {
  const { user } = useAuth();
  const search = useSearch({ from: "/app" });
  const [phase, setPhase] = useState<Phase>("intake");
  const [businessName, setBusinessName] = useState(search.businessName ?? "");
  const [loadingStep, setLoadingStep] = useState("");
  const [business, setBusiness] = useState<Record<string, unknown> | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [themes, setThemes] = useState<MicroTheme[]>([]);
  const [predictions, setPredictions] = useState<PredictionCard[]>([]);
  const [growthActions, setGrowthActions] = useState<GrowthAction[]>([]);
  const [liveConnected, setLiveConnected] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [sentimentFilter, setSentimentFilter] = useState<SentimentFilter>("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");

  const positiveCount = reviews.filter((r) => r.stars >= 4).length;
  const neutralCount = reviews.filter((r) => r.stars === 3).length;
  const negativeCount = reviews.filter((r) => r.stars <= 2).length;
  const sourceCounts = reviews.reduce<Record<string, number>>((acc, r) => {
    acc[r.source] = (acc[r.source] ?? 0) + 1;
    return acc;
  }, {});
  const sources = Object.keys(sourceCounts).sort((a, b) => sourceCounts[b] - sourceCounts[a]);

  const filteredReviews = reviews.filter((r) => {
    if (sourceFilter !== "all" && r.source !== sourceFilter) return false;
    if (sentimentFilter === "positive") return r.stars >= 4;
    if (sentimentFilter === "neutral") return r.stars === 3;
    if (sentimentFilter === "negative") return r.stars <= 2;
    return true;
  });

  useAgentStream(business?.id as string | undefined, {
    onReady: () => setLiveConnected(true),
    onCard: (card) =>
      setPredictions((prev) => (prev.some((p) => p.id === card.id) ? prev : [card, ...prev])),
    onAlert: (a) =>
      setAlerts((prev) => (a.id && prev.some((p) => p.id === a.id) ? prev : [a, ...prev])),
  });

  async function runScan(name: string) {
    setPhase("loading");
    setLoadingStep("Scraping Google, Yelp, Trustpilot, BBB, Tripadvisor…");
    const t1 = setTimeout(() => setLoadingStep("Agent: themes, alerts, 7-day predictions…"), 1500);
    const t2 = setTimeout(() => setLoadingStep("Saving to Supabase…"), 3000);

    try {
      const res = await fetch(apiUrl("/api/business/scan"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessName: name, userId: user?.id }),
      });
      const data = await res.json();
      clearTimeout(t1);
      clearTimeout(t2);
      if (!res.ok) throw new Error(data.details || data.error || `HTTP ${res.status}`);
      setBusiness(data.business);
      setReviews(data.reviews || []);
      setAlerts(data.alerts || []);
      setThemes(data.micro_themes || []);
      setPredictions(data.prediction_cards || []);
      setGrowthActions(data.growth_actions || []);
      setSentimentFilter("all");
      setSourceFilter("all");
      setScanError(null);
      setPhase("dashboard");
    } catch (e) {
      console.warn(e);
      clearTimeout(t1);
      clearTimeout(t2);
      setScanError(e instanceof Error ? e.message : "Scan failed — is the API running on :3001?");
      setPhase("dashboard");
      setBusiness({ name });
      setReviews([]);
      setAlerts([]);
      setThemes([]);
      setPredictions([]);
      setGrowthActions([]);
    }
  }

  useEffect(() => {
    if (search.businessName) {
      setBusinessName(search.businessName);
      runScan(search.businessName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search.businessName]);

  return (
    <main className="relative mx-auto max-w-[1240px] px-5 pb-16 pt-8 sm:px-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link to="/" className="ss-btn-ghost text-[12px]">
          ← Home
        </Link>
        <span className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-grape)]">
          Review workspace
        </span>
      </div>
        <AnimatePresence mode="wait">
          {phase === "intake" && (
            <motion.div
              key="intake"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="mx-auto max-w-xl py-12 text-center"
            >
              <span className="ss-mono rounded-full border ss-rule-2 bg-[var(--ss-soft)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[.2em] text-[var(--ss-grape)]">
                Review workspace
              </span>
              <h1 className="ss-serif mt-6 text-4xl text-[var(--ss-ink)] sm:text-5xl">
                Monitor <span className="text-[var(--ss-grape)]">your reputation</span>
              </h1>
              <p className="mt-4 text-[var(--ss-ink-2)]">
                Just the brand or business name. We scrape Google, Yelp, Trustpilot, BBB, and Tripadvisor — good and bad reviews — then DeepSeek mines growth insights.
              </p>
              <div className="mt-8 space-y-3 text-left">
                <label className="ss-mono block text-[10px] font-semibold uppercase tracking-wider text-[var(--ss-mute)]">
                  Business or brand name
                </label>
                <div className="flex items-center gap-2 rounded-full border ss-rule bg-white px-4 py-3 shadow-[var(--ss-shadow)]">
                  <Building2 className="h-4 w-4 text-[var(--ss-mute)]" />
                  <input
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Starbucks, Mike's Plumbing, …"
                    className="flex-1 bg-transparent text-sm outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => runScan(businessName)}
                  className="ss-btn-primary mt-4 w-full"
                >
                  <Radar className="h-4 w-4" style={{ animation: "ss-radar 8s linear infinite" }} />
                  Start monitoring
                </button>
              </div>
            </motion.div>
          )}

          {phase === "loading" && (
            <motion.div
              key="load"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center gap-6 py-24"
            >
              <div
                className="relative flex h-28 w-28 items-center justify-center rounded-full border-2 border-transparent border-t-[var(--ss-grape)] opacity-70"
                style={{ animation: "ss-radar-slow 3.5s linear infinite" }}
              >
                <Bell className="h-8 w-8 text-[var(--ss-grape)]" />
              </div>
              <p className="ss-mono text-sm italic text-[var(--ss-grape)]">{loadingStep}</p>
            </motion.div>
          )}

          {phase === "dashboard" && (
            <motion.div
              key="dash"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="space-y-8"
            >
              <div className="ss-card ss-stagger flex flex-wrap items-end justify-between gap-4 p-6" style={{ "--i": 0 } as React.CSSProperties}>
                <div>
                  <h2 className="ss-serif text-3xl text-[var(--ss-ink)]">
                    {String(business?.name ?? businessName)}
                  </h2>
                </div>
                <div className="ss-mono flex items-center gap-2 text-[11px] text-[var(--ss-grape)]">
                  <span>
                    {reviews.length} reviews · {alerts.length} alerts
                    {predictions.length > 0 ? ` · ${predictions.length} predictions` : ""}
                  </span>
                  {liveConnected && (
                    <span className="inline-flex items-center gap-1.5 rounded-full border ss-rule-2 bg-[var(--ss-soft)] px-2 py-0.5 text-[9px] uppercase tracking-[.14em]">
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-[var(--ss-grape)]"
                        style={{ animation: "ss-ping 1.6s ease-in-out infinite" }}
                      />
                      Live
                    </span>
                  )}
                </div>
              </div>

              {scanError && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <p className="font-medium">Scan issue</p>
                  <p className="mt-1 text-[13px]">{scanError}</p>
                  <p className="ss-mono mt-2 text-[10px] text-amber-700">
                    Tip: run <code className="rounded bg-white/60 px-1">npm run dev:api</code> then retry. First scan takes ~60s.
                  </p>
                </div>
              )}

              {!scanError && reviews.length < 5 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  <p className="font-medium">Not enough public reviews to analyze ({reviews.length} found)</p>
                  <p className="mt-1 text-[13px]">
                    Need at least 5 scrapeable review texts. Google may list 200+ reviews on Maps, but only a handful are visible to our scraper without a Maps API.
                  </p>
                  <ul className="ss-mono mt-2 list-disc pl-5 text-[10px] text-amber-800 space-y-1">
                    <li>Use the exact brand or business name as listed publicly (e.g. Starbucks, Plumbing Guys of El Paso)</li>
                    <li>Sources checked: Google · Trustpilot · Yelp · BBB · Tripadvisor</li>
                  </ul>
                </div>
              )}

              {!scanError && reviews.length >= 5 && reviews.length < 10 && (
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
                  <p className="font-medium">Limited sample ({reviews.length} reviews scraped)</p>
                  <p className="mt-1 text-[13px]">
                    Themes and growth actions run on what we could extract. Predictions need 10+ reviews — Google Maps may show hundreds, but scrape.do only returns the snippets visible on search.
                  </p>
                </div>
              )}

              <PredictionCardsStrip cards={predictions} />

              <GrowthActionsStrip actions={growthActions} />

              {reviews.length > 0 && (
                <div className="ss-card space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="ss-mono text-[10px] font-semibold uppercase tracking-[.2em] text-[var(--ss-ink)]">
                      Review breakdown
                    </h3>
                    <div className="ss-mono flex flex-wrap gap-2 text-[10px]">
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800">
                        <ThumbsUp className="mr-1 inline h-3 w-3" />
                        {positiveCount} positive
                      </span>
                      <span className="rounded-full border ss-rule-2 bg-[var(--ss-soft)] px-2.5 py-1 text-[var(--ss-ink-2)]">
                        <MessageCircle className="mr-1 inline h-3 w-3" />
                        {neutralCount} neutral
                      </span>
                      <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-red-800">
                        <ThumbsDown className="mr-1 inline h-3 w-3" />
                        {negativeCount} negative
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sources.map((src) => (
                      <button
                        key={src}
                        type="button"
                        onClick={() => setSourceFilter(sourceFilter === src ? "all" : src)}
                        className={`ss-mono rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-wide transition-colors ${
                          sourceFilter === src
                            ? "border-[var(--ss-grape)] bg-[var(--ss-grape)] text-white"
                            : "ss-rule-2 bg-white text-[var(--ss-ink-2)] hover:border-[var(--ss-grape)]"
                        }`}
                      >
                        {src} · {sourceCounts[src]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid gap-6 lg:grid-cols-12">
                <section className="lg:col-span-3 space-y-3">
                  <h3 className="ss-mono flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.2em] text-[var(--ss-ink)]">
                    <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
                    Instant alerts
                  </h3>
                  {alerts.length === 0 ? (
                    <p className="text-sm text-[var(--ss-mute)]">No critical alerts right now.</p>
                  ) : (
                    alerts.map((a, i) => (
                      <div
                        key={a.id ?? i}
                        className={`rounded-xl border border-red-200 bg-red-50/80 p-4 ${a.severity === "high" ? "ss-sheen" : ""}`}
                        style={{ "--i": i + 1, animation: "ss-stagger-rise 0.45s ease-out both" } as React.CSSProperties}
                      >
                        <p className="text-[11px] font-semibold uppercase text-red-700">{a.severity}</p>
                        <p className="mt-1 text-sm font-medium text-[var(--ss-ink)]">{a.message}</p>
                        {a.excerpt && (
                          <p className="mt-2 text-[11px] italic text-[var(--ss-ink-2)]">"{a.excerpt}"</p>
                        )}
                        {a.source && (
                          <p className="ss-mono mt-2 text-[10px] text-[var(--ss-mute)]">
                            {a.source} · {a.stars}★
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </section>

                <section className="lg:col-span-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="ss-mono text-[10px] font-semibold uppercase tracking-[.2em] text-[var(--ss-ink)]">
                      Live review feed
                    </h3>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: "all", label: "All" },
                          { id: "positive", label: "Good" },
                          { id: "neutral", label: "Mixed" },
                          { id: "negative", label: "Bad" },
                        ] as const
                      ).map(({ id, label }) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setSentimentFilter(id)}
                          className={`ss-mono rounded-full px-2.5 py-1 text-[9px] font-semibold uppercase tracking-wide ${
                            sentimentFilter === id
                              ? "bg-[var(--ss-grape)] text-white"
                              : "border ss-rule-2 bg-white text-[var(--ss-mute)]"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <p className="ss-mono text-[10px] text-[var(--ss-mute)]">
                    Showing {filteredReviews.length} of {reviews.length}
                    {sourceFilter !== "all" ? ` · ${sourceFilter}` : ""}
                  </p>
                  <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
                    {filteredReviews.length === 0 ? (
                      <p className="text-sm text-[var(--ss-mute)]">No reviews match this filter.</p>
                    ) : (
                      filteredReviews.map((r, i) => {
                        const tone =
                          r.stars >= 4
                            ? "border-emerald-200 bg-emerald-50/40"
                            : r.stars <= 2
                              ? "border-red-200 bg-red-50/40"
                              : "ss-rule";
                        return (
                          <article
                            key={r.id}
                            className={`ss-card ss-stagger border p-4 ${tone}`}
                            style={{ "--i": i } as React.CSSProperties}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="ss-mono text-[10px] font-bold uppercase text-[var(--ss-grape)]">
                                {r.source}
                              </span>
                              <Stars n={r.stars} />
                            </div>
                            <p className="mt-2 text-sm text-[var(--ss-ink)]">{r.text}</p>
                            {r.reviewer && (
                              <p className="ss-mono mt-2 text-[10px] text-[var(--ss-mute)]">— {r.reviewer}</p>
                            )}
                          </article>
                        );
                      })
                    )}
                  </div>
                </section>

                <section className="lg:col-span-3 space-y-3">
                  <h3 className="ss-mono flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[.2em] text-[var(--ss-ink)]">
                    <Sparkles className="h-3.5 w-3.5 text-[var(--ss-grape)]" />
                    Micro-themes
                  </h3>
                  {themes.map((t, i) => (
                    <div
                      key={i}
                      className="rounded-xl border ss-rule-2 bg-[var(--ss-soft)] px-4 py-3"
                      style={{ "--i": i, animation: "ss-pop 0.5s ease-out both" } as React.CSSProperties}
                    >
                      <p className="ss-serif text-lg text-[var(--ss-grape)]">"{t.phrase}"</p>
                      <p className="ss-mono mt-1 text-[10px] text-[var(--ss-mute)]">
                        ×{t.count} · {(t.sources || []).join(", ") || "multi-source"}
                      </p>
                    </div>
                  ))}
                </section>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
    </main>
  );
}

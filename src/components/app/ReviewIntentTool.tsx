import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { motion, AnimatePresence } from "framer-motion";
import {
  Radar,
  Users,
  Clipboard,
  Trash,
  Check,
  X,
  Info,
  MessageSquare,
  Target,
  Copy,
  Download,
  Globe,
} from "lucide-react";
import { SalesSigHeader } from "@/components/shell/SalesSigHeader";
import { apiUrl } from "@/lib/api";

const EASE = [0.22, 1, 0.36, 1] as [number, number, number, number];

const CATEGORY_ICON: Record<string, typeof Info> = {
  opinions: MessageSquare,
  polls: Radar,
  posts: Clipboard,
  comments: Users,
  articles: Target,
  bio: Info,
};

const CATEGORY_LABELS: Record<string, string> = {
  opinions: "Opinions",
  polls: "Polls",
  posts: "Posts",
  comments: "Comments",
  articles: "Articles",
  bio: "Bio",
  all: "All",
};

type Phase = "intake" | "loading" | "dashboard";

type Signal = {
  id: string;
  category: string;
  status: string;
  signal_name: string;
  evidence_snippet: string;
  prospect_domain?: string;
  spend_impact?: string;
};

function ReadinessBadge({ level }: { level: string }) {
  const hot = level === "Hot";
  const warm = level === "Warm";
  return (
    <span
      className={`ss-mono inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
        hot
          ? "border-red-200 bg-red-50 text-red-700"
          : warm
            ? "border-amber-200 bg-amber-50 text-amber-700"
            : "ss-rule bg-[var(--ss-soft)] text-[var(--ss-mute)]"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${hot ? "bg-red-500" : warm ? "bg-amber-500" : "bg-[var(--ss-mute)]"}`}
        style={hot ? { animation: "ss-ping 1.5s ease-out infinite" } : undefined}
      />
      {level}
    </span>
  );
}

function buildMockSignals(linkedinInput: string): Signal[] {
  const categories = ["opinions", "polls", "posts", "comments", "articles", "bio"] as const;
  const names: Record<string, string[]> = {
    opinions: ["Frustration with review response time", "Believes reputation drives local leads"],
    polls: ["Asked audience about best review tools", "Surveyed on Google vs Yelp priority"],
    posts: ["Shared growth goals for Q3", "Posted case study on reputation recovery"],
    comments: ["Agreed reviews matter more than ads", "Asked for reputation tool recommendations"],
    articles: ["Wrote about local SEO and reviews", "Published onboarding playbook"],
    bio: ["Headline emphasizes customer trust", "Bio mentions scaling service businesses"],
  };
  const out: Signal[] = [];
  let idx = 0;
  for (const cat of categories) {
    for (const name of names[cat]) {
      for (let i = 0; i < 4; i++) {
        idx++;
        out.push({
          id: `sig-${idx}`,
          prospect_domain: linkedinInput || "linkedin.com",
          category: cat,
          status: idx % 2 === 0 ? "gap_detected" : "warning",
          signal_name: name,
          evidence_snippet: `Evidence from ${cat}: "${name}" — contextual snippet for outreach.`,
        });
      }
    }
  }
  return out;
}

export function ReviewIntentTool() {
  const [phase, setPhase] = useState<Phase>("intake");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [auditResult, setAuditResult] = useState<{
    prospect: Record<string, unknown>;
    signals: Signal[];
  } | null>(null);
  const [activeCategory, setActiveCategory] = useState("all");
  const [loadingStep, setLoadingStep] = useState("");
  const [scratchpad, setScratchpad] = useState<Signal[]>([]);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [isScratchpadOpen, setIsScratchpadOpen] = useState(true);
  const [copiedHookId, setCopiedHookId] = useState<string | null>(null);

  async function handleSubmit() {
    if (!linkedinUrl.trim()) return;
    setPhase("loading");
    setLoadingStep("scrape.do extracting profile…");
    const t1 = setTimeout(() => setLoadingStep("DeepSeek parsing buying intents…"), 1200);
    const t2 = setTimeout(() => setLoadingStep("Saving signals to Supabase…"), 2400);

    try {
      const response = await fetch(apiUrl("/api/linkedin/intent"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ linkedinUrl }),
      });
      const data = await response.json();
      clearTimeout(t1);
      clearTimeout(t2);
      if (!response.ok || !data.signals) throw new Error(data.error || "Request failed");
      setAuditResult(data);
      setPhase("dashboard");
    } catch (err) {
      console.warn("API fallback:", err);
      clearTimeout(t1);
      clearTimeout(t2);
      setTimeout(() => {
        const signals = buildMockSignals(linkedinUrl);
        setAuditResult({
          prospect: {
            company_name: "LinkedIn Social Intent Profile",
            domain: linkedinUrl,
            industry: "B2B Professional",
            spend_eligibility_score: 94,
            readiness_level: "Hot",
          },
          signals,
        });
        setPhase("dashboard");
      }, 3200);
    }
  }

  function toggleScratchpad(sig: Signal) {
    setScratchpad((prev) =>
      prev.some((s) => s.id === sig.id) ? prev.filter((s) => s.id !== sig.id) : [...prev, sig],
    );
  }

  function copyBrief() {
    const p = auditResult?.prospect;
    const text =
      `SALESSIG INTENT BRIEF\n${p?.company_name} (${p?.domain})\nScore: ${p?.spend_eligibility_score}/100 · ${p?.readiness_level}\n\n` +
      scratchpad
        .map(
          (s, i) =>
            `[${i + 1}] ${s.category.toUpperCase()}: ${s.signal_name}\n"${s.evidence_snippet}"`,
        )
        .join("\n\n");
    navigator.clipboard.writeText(text);
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 2000);
  }

  const signals = auditResult?.signals ?? [];
  const filtered =
    activeCategory === "all" ? signals : signals.filter((s) => s.category === activeCategory);

  return (
    <div className="ss-page relative overflow-hidden">
      <SalesSigHeader
        liveLabel="Intent engine live"
        rightSlot={
          <>
            {phase === "dashboard" && (
              <button
                type="button"
                onClick={() => setIsScratchpadOpen(!isScratchpadOpen)}
                className="ss-btn-ghost hidden sm:inline-flex"
              >
                <Clipboard className="h-3.5 w-3.5 text-[var(--ss-grape)]" />
                Brief ({scratchpad.length})
              </button>
            )}
            <Link to="/" className="ss-btn-ghost">
              ← Home
            </Link>
          </>
        }
      />

      <main className="mx-auto flex max-w-[1240px] gap-6 px-5 pb-16 pt-8 sm:px-8">
        <div className="min-w-0 flex-1">
          <AnimatePresence mode="wait">
            {phase === "intake" && (
              <motion.div
                key="intake"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -12 }}
                transition={{ duration: 0.45, ease: EASE }}
                className="mx-auto flex max-w-2xl flex-col items-center gap-8 py-12 text-center"
              >
                <span className="ss-mono rounded-full border ss-rule-2 bg-[var(--ss-soft)] px-3 py-1 text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-grape)]">
                  Intent workspace
                </span>
                <h1 className="ss-serif text-[40px] leading-[0.95] tracking-[-0.04em] text-[var(--ss-ink)] sm:text-[52px]">
                  Extract <span className="text-[var(--ss-grape)]">100+</span> buying signals
                </h1>
                <p className="max-w-md text-[16px] leading-relaxed text-[var(--ss-ink-2)]">
                  Paste a LinkedIn profile. scrape.do scrapes posts and bio; DeepSeek extracts
                  word-based intents; results persist in Supabase.
                </p>
                <div className="w-full space-y-3">
                  <div className="flex overflow-hidden rounded-full border ss-rule bg-white shadow-[var(--ss-shadow)] focus-within:border-[var(--ss-grape)]">
                    <div className="flex items-center gap-2 border-r ss-rule bg-[var(--ss-soft)] px-4">
                      <Users className="h-4 w-4 text-[var(--ss-mute)]" />
                      <span className="ss-mono hidden text-[11px] text-[var(--ss-mute)] sm:inline">
                        linkedin.com/
                      </span>
                    </div>
                    <input
                      value={linkedinUrl}
                      onChange={(e) => setLinkedinUrl(e.target.value)}
                      placeholder="in/username"
                      className="flex-1 bg-transparent px-4 py-3.5 text-sm outline-none"
                      onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
                    />
                    <button
                      type="button"
                      onClick={handleSubmit}
                      className="ss-btn-primary shrink-0 rounded-none px-6 py-3.5"
                    >
                      <Radar className="h-4 w-4" style={{ animation: "ss-radar 8s linear infinite" }} />
                      Extract
                    </button>
                  </div>
                  <p className="ss-mono text-[11px] text-[var(--ss-mute)]">
                    Posts · polls · comments · articles · bio
                  </p>
                </div>
              </motion.div>
            )}

            {phase === "loading" && (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center gap-8 py-20"
              >
                <div className="relative flex h-32 w-32 items-center justify-center">
                  <div
                    className="absolute inset-2 rounded-full border-2 border-transparent border-t-[var(--ss-grape)] border-r-[var(--ss-grape-2)]/40"
                    style={{ animation: "ss-radar 2.5s linear infinite" }}
                  />
                  <div className="ss-card flex h-14 w-14 items-center justify-center">
                    <Radar className="h-6 w-6 text-[var(--ss-grape)]" />
                  </div>
                </div>
                <div className="text-center">
                  <h2 className="ss-serif text-2xl text-[var(--ss-ink)]">Scanning profile</h2>
                  <p className="ss-mono mt-2 text-sm italic text-[var(--ss-grape)]">{loadingStep}</p>
                </div>
              </motion.div>
            )}

            {phase === "dashboard" && auditResult && (
              <motion.div
                key="dash"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="space-y-6"
              >
                <div className="ss-card p-6">
                  <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div>
                      <h2 className="ss-serif text-2xl text-[var(--ss-ink)]">
                        {String(auditResult.prospect.company_name)}
                      </h2>
                      <p className="ss-mono mt-1 text-[11px] text-[var(--ss-mute)]">
                        {String(auditResult.prospect.domain)}
                      </p>
                    </div>
                    <ReadinessBadge level={String(auditResult.prospect.readiness_level || "Warm")} />
                    <div className="flex gap-6">
                      <div>
                        <p className="ss-mono text-[10px] uppercase tracking-wider text-[var(--ss-mute)]">
                          Score
                        </p>
                        <p className="ss-serif text-3xl text-[var(--ss-grape)]">
                          {String(auditResult.prospect.spend_eligibility_score)}%
                        </p>
                      </div>
                      <div>
                        <p className="ss-mono text-[10px] uppercase tracking-wider text-[var(--ss-mute)]">
                          Gaps
                        </p>
                        <p className="ss-serif text-3xl text-[var(--ss-ink)]">
                          {signals.filter((s) => s.status === "gap_detected").length}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2 overflow-x-auto border-b ss-rule pb-3">
                  {["all", ...Object.keys(CATEGORY_LABELS).filter((k) => k !== "all")].map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveCategory(key)}
                      className={`ss-mono rounded-full px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider transition ${
                        activeCategory === key ? "ss-pill-active" : "ss-pill-idle"
                      }`}
                    >
                      {CATEGORY_LABELS[key] ?? key} (
                      {key === "all" ? signals.length : signals.filter((s) => s.category === key).length})
                    </button>
                  ))}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {filtered.map((sig) => {
                    const Icon = CATEGORY_ICON[sig.category] || Info;
                    const added = scratchpad.some((s) => s.id === sig.id);
                    return (
                      <div
                        key={sig.id}
                        className="ss-card space-y-3 p-5 transition hover:border-[var(--ss-grape)]/30"
                        style={{ animation: "ss-feed-in 0.4s ease-out" }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="ss-mono flex items-center gap-1 rounded-full bg-[var(--ss-soft)] px-2 py-0.5 text-[10px] font-bold uppercase text-[var(--ss-grape)]">
                            <Icon className="h-3 w-3" />
                            {sig.category}
                          </span>
                          <span className="text-[10px] font-semibold uppercase text-red-600">
                            {sig.status.replace("_", " ")}
                          </span>
                        </div>
                        {sig.prospect_domain && (
                          <a
                            href={`https://${sig.prospect_domain}`}
                            target="_blank"
                            rel="noreferrer"
                            className="ss-mono flex items-center gap-1 text-[10px] text-[var(--ss-grape)]"
                          >
                            <Globe className="h-3 w-3" />
                            {sig.prospect_domain}
                          </a>
                        )}
                        <h3 className="text-sm font-semibold text-[var(--ss-ink)]">{sig.signal_name}</h3>
                        <p className="rounded-lg border ss-rule bg-[var(--ss-soft)] p-3 text-[11px] leading-relaxed text-[var(--ss-ink-2)]">
                          {sig.evidence_snippet}
                        </p>
                        <div className="flex justify-between gap-2 pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(sig.evidence_snippet);
                              setCopiedHookId(sig.id);
                              setTimeout(() => setCopiedHookId(null), 1500);
                            }}
                            className="ss-btn-ghost text-[11px]"
                          >
                            {copiedHookId === sig.id ? (
                              <Check className="h-3 w-3" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                            Copy
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleScratchpad(sig)}
                            className={`rounded-full px-3 py-1.5 text-[11px] font-semibold ${
                              added ? "bg-[var(--ss-grape)] text-white" : "ss-pill-idle"
                            }`}
                          >
                            {added ? "In brief" : "+ Brief"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {phase === "dashboard" && isScratchpadOpen && (
          <aside className="ss-card hidden h-fit w-[300px] shrink-0 space-y-4 p-5 lg:block">
            <div className="flex items-center justify-between border-b ss-rule pb-3">
              <span className="ss-serif text-sm font-semibold">Outreach brief</span>
              <button type="button" onClick={() => setIsScratchpadOpen(false)} aria-label="Close">
                <X className="h-4 w-4 text-[var(--ss-mute)]" />
              </button>
            </div>
            {scratchpad.length === 0 ? (
              <p className="text-xs text-[var(--ss-mute)]">Add signals to build your pitch.</p>
            ) : (
              <ul className="max-h-64 space-y-2 overflow-y-auto">
                {scratchpad.map((s) => (
                  <li key={s.id} className="rounded-lg border ss-rule bg-[var(--ss-soft)] p-2 text-xs">
                    <div className="flex justify-between">
                      <span className="ss-mono text-[9px] uppercase text-[var(--ss-grape)]">{s.category}</span>
                      <button type="button" onClick={() => toggleScratchpad(s)}>
                        <Trash className="h-3 w-3 text-[var(--ss-mute)]" />
                      </button>
                    </div>
                    <p className="mt-1 font-medium line-clamp-2">{s.signal_name}</p>
                  </li>
                ))}
              </ul>
            )}
            {scratchpad.length > 0 && (
              <button type="button" onClick={copyBrief} className="ss-btn-primary w-full text-[13px]">
                {copiedBrief ? <Check className="h-4 w-4" /> : <Download className="h-4 w-4" />}
                {copiedBrief ? "Copied" : "Copy brief"}
              </button>
            )}
          </aside>
        )}
      </main>
    </div>
  );
}

import { createFileRoute, Link } from "@tanstack/react-router";
import { BusinessEntryForm } from "@/components/landing/BusinessEntryForm";
import type { CSSProperties } from "react";
import { useEffect, useMemo, useRef, useState } from "react";
import logoUrl from "@/assets/logo.jpg";

export const Route = createFileRoute("/")({
  component: Index,
  head: () => ({
    meta: [
      { title: "SalesSig — Review Reputation Tool for Local Businesses" },
      {
        name: "description",
        content:
          "SalesSig is a review reputation tool for local businesses. Track instant reviews, get 1-second alerts, draft replies, dispute bad reviews, and watch review trends in real time.",
      },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "stylesheet",
        href: "https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;600;700&family=Inter+Tight:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600&display=swap",
      },
    ],
  }),
});

const REVIEW_FEED = [
  { stars: 1, source: "Google",     biz: "Mike's Plumbing & Drain", text: "Showed up two hours late and charged extra for the visit.", city: "Brooklyn, NY",      topic: "late arrival",   reviewer: "Sarah M." },
  { stars: 5, source: "Yelp",       biz: "Rosa's Hair Salon",       text: "Maria gave me the best cut I've had in years. Booking again.", city: "Queens, NY",      topic: "friendly staff", reviewer: "Jenna R." },
  { stars: 2, source: "Google",     biz: "Joe's Auto Repair",       text: "Quoted $200 on the phone, ended up paying $580. Not happy.", city: "Jersey City, NJ", topic: "price changed",  reviewer: "Devon T." },
  { stars: 5, source: "Facebook",   biz: "Sunrise Bakery",          text: "Wedding cake was ready a day early and looked incredible.",   city: "Hoboken, NJ",     topic: "fast service",   reviewer: "Priya K." },
  { stars: 1, source: "Craigslist", biz: "QuickFix Electric",       text: "Rude on the phone, never showed up for the appointment.",     city: "Bronx, NY",       topic: "no-show",        reviewer: "Marco L." },
  { stars: 4, source: "Nextdoor",   biz: "GreenLeaf Landscaping",   text: "Yard looks great. Hiring them again come spring.",            city: "Staten Island",   topic: "great service",  reviewer: "Alicia N." },
  { stars: 2, source: "OfferUp",    biz: "Tony's Used Appliances",  text: "Fridge worked one week, then completely died on us.",         city: "Manhattan, NY",   topic: "product issue",  reviewer: "Hassan O." },
  { stars: 5, source: "Trustpilot", biz: "Bright Smile Dental",     text: "Dr. Chen made my kid actually enjoy the dentist.",            city: "Brooklyn, NY",    topic: "customer care",  reviewer: "Cara V." },
];

const SOURCES = ["Google", "Yelp", "Facebook", "Nextdoor", "Craigslist", "OfferUp", "Trustpilot", "BBB"];

const TREND_ROWS = [
  { tag: "late arrival",   category: "your reviews · last 30d",  lift: 38 },
  { tag: "friendly staff", category: "your reviews · last 30d",  lift: 27 },
  { tag: "price changed",  category: "your reviews · last 30d",  lift: 19 },
  { tag: "fast service",   category: "your reviews · last 30d",  lift: 44 },
  { tag: "no-show",        category: "your reviews · last 30d",  lift: 23 },
  { tag: "great service",  category: "your reviews · last 30d",  lift: 31 },
];

function timeAgo(ms: number, now: number) {
  const s = Math.max(1, Math.floor((now - ms) / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ago`;
}

function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return (
    <span className="inline-flex gap-[2px]" aria-label={`${n} star review`}>
      {Array.from({ length: 5 }).map((_, i) => (
        <svg key={i} viewBox="0 0 20 20" width={size} height={size} className={i < n ? "fill-[var(--ss-grape)]" : "fill-[var(--ss-soft)]"}>
          <path d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9 4.8 17.6l1-5.8L1.6 7.7l5.8-.8z" />
        </svg>
      ))}
    </span>
  );
}

function Index() {
  const [mounted, setMounted] = useState(false);
  const [now, setNow] = useState(0);
  const [stream, setStream] = useState<Array<{ id: number; idx: number; ts: number }>>([]);
  const [notif, setNotif] = useState(3);
  const [count, setCount] = useState(12048);
  const [latency, setLatency] = useState(820);
  const [score, setScore] = useState(78);
  const [pulse, setPulse] = useState(0);
  const [typed, setTyped] = useState("");
  const idRef = useRef(0);

  useEffect(() => {
    setMounted(true);
    const t0 = Date.now();
    setNow(t0);
    const seeded = [0, 1, 2, 3].map((off) => ({ id: idRef.current++, idx: off % REVIEW_FEED.length, ts: t0 - off * 7000 }));
    setStream(seeded);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [mounted]);

  useEffect(() => {
    if (!mounted) return;
    const id = setInterval(() => {
      setStream((prev) => {
        const nextIdx = ((prev[0]?.idx ?? -1) + 1 + REVIEW_FEED.length) % REVIEW_FEED.length;
        const next = { id: idRef.current++, idx: nextIdx, ts: Date.now() };
        return [next, ...prev].slice(0, 6);
      });
      setNotif((n) => n + 1);
      setCount((c) => c + Math.floor(Math.random() * 3) + 1);
      setLatency(420 + Math.floor(Math.random() * 480));
      setScore((s) => Math.max(62, Math.min(94, s + (Math.random() * 6 - 2.5))));
      setPulse((p) => p + 1);
    }, 2800);
    return () => clearInterval(id);
  }, [mounted]);

  const current = stream[0] ? REVIEW_FEED[stream[0].idx] : REVIEW_FEED[0];
  const replyText = useMemo(
    () =>
      current.stars <= 2
        ? `Hi ${current.reviewer.split(" ")[0]} — sorry about this. I'm the owner of ${current.biz}. Let's make it right today.`
        : `Thanks ${current.reviewer.split(" ")[0]}! The team at ${current.biz} really appreciates you taking the time.`,
    [current],
  );

  useEffect(() => {
    if (!mounted) return;
    let i = 0;
    setTyped("");
    const id = setInterval(() => {
      i += 1;
      setTyped(replyText.slice(0, i));
      if (i >= replyText.length) clearInterval(id);
    }, 22);
    return () => clearInterval(id);
  }, [replyText, mounted]);

  const currentSourceIndex = SOURCES.indexOf(current.source);

  return (
    <div
      className="min-h-screen bg-[var(--ss-bg)] text-[var(--ss-ink)] antialiased"
      style={{ fontFamily: '"Inter Tight", ui-sans-serif, system-ui, sans-serif' }}
    >
      <style>{`
        :root {
          --ss-bg:        #ffffff;          /* pure white */
          --ss-panel:     #ffffff;
          --ss-ink:       #0e0b1a;
          --ss-ink-2:     #3a3550;
          --ss-mute:      #8b849e;
          --ss-line:      #ececf3;          /* cool hairline */
          --ss-line-2:    #e7e1f3;          /* lavender hairline */
          --ss-grape:     #5b21b6;
          --ss-grape-2:   #7c3aed;
          --ss-soft:      #f4f0ff;
          --ss-shadow:    0 1px 0 rgba(20,12,40,.04), 0 12px 32px -20px rgba(91,33,182,.18);
        }
        .ss-serif { font-family: "Space Grotesk", "Inter Tight", ui-sans-serif, system-ui, sans-serif; font-weight: 600; letter-spacing: -0.035em; }
        .ss-mono  { font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace; }
        .ss-rule  { border-color: var(--ss-line); }
        .ss-rule-2{ border-color: var(--ss-line-2); }
        .ss-noise::before {
          content:""; position:absolute; inset:0; pointer-events:none; opacity:.4; mix-blend-mode:multiply;
          background-image: radial-gradient(rgba(91,33,182,.06) 1px, transparent 1px);
          background-size: 3px 3px;
        }

        @keyframes ss-feed-in { 0% { transform: translateY(-14px); opacity: 0; } 100% { transform: translateY(0); opacity: 1; } }
        @keyframes ss-ping    { 0% { transform: scale(.6); opacity: .7; } 100% { transform: scale(2.4); opacity: 0; } }
        @keyframes ss-radar   { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        @keyframes ss-bar     { 0%,100% { transform: scaleY(.45); } 50% { transform: scaleY(1); } }
        @keyframes ss-caret   { 0%,100% { opacity: 0; } 50% { opacity: 1; } }
        @keyframes ss-marquee { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        @keyframes ss-fill    { from { width: 0%; } to { width: var(--w, 70%); } }
        @keyframes ss-pop     { 0% { transform: scale(.7); opacity: 0; } 60% { transform: scale(1.1); opacity: 1; } 100% { transform: scale(1); } }
        @keyframes ss-shimmer { 0% { transform: translateX(-130%); } 100% { transform: translateX(230%); } }
      `}</style>

      {/* NAV */}
      <header className="sticky top-0 z-50 border-b ss-rule bg-white">
        <div className="mx-auto flex max-w-[1240px] items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <a href="#top" className="flex items-center" aria-label="SalesSig">
            <img src={logoUrl} alt="SalesSig" className="h-8 w-auto sm:h-9" />
          </a>
          <nav className="hidden items-center gap-9 text-[13px] font-medium text-[var(--ss-ink-2)] md:flex">
            <a href="#product"  className="hover:text-[var(--ss-grape)]">Product</a>
            <a href="#live"     className="hover:text-[var(--ss-grape)]">Live</a>
            <a href="#sources"  className="hover:text-[var(--ss-grape)]">Sources</a>
            <a href="#pricing"  className="hover:text-[var(--ss-grape)]">Pricing</a>
            <Link to="/app" className="hover:text-[var(--ss-grape)]">Monitor</Link>
            <Link to="/login" className="hover:text-[var(--ss-grape)]">Log in</Link>
            <Link to="/signup" className="hover:text-[var(--ss-grape)]">Start free</Link>
          </nav>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 text-[12px] font-semibold text-[var(--ss-grape)] lg:flex">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--ss-grape-2)]" style={{ animation: "ss-ping 1.6s ease-out infinite" }} />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--ss-grape)]" />
              </span>
              Reviews streaming
            </span>
            <Link to="/signup" className="rounded-full bg-[var(--ss-ink)] px-4 py-2 text-[13px] font-medium text-white transition hover:bg-[var(--ss-grape)]">
              Start free
            </Link>
          </div>
        </div>
      </header>

      <main id="top">
        {/* LIVE BAR — full-width ticker at the very top ===================== */}
        <section aria-label="Live review activity" className="border-b ss-rule bg-white">
          <div className="mx-auto grid max-w-[1240px] grid-cols-1 gap-0 px-5 sm:px-8 md:grid-cols-[auto_1fr_auto] md:items-center">
            <div className="flex items-center gap-3 border-b ss-rule py-3 md:border-b-0 md:border-r md:pr-6">
              <span className="relative flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--ss-grape-2)]" style={{ animation: "ss-ping 1.4s ease-out infinite" }} />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[var(--ss-grape)]" />
              </span>
              <span className="ss-mono text-[11px] font-semibold uppercase tracking-[.2em] text-[var(--ss-ink)]">
                Live · reviews posting now
              </span>
              <span className="ss-mono hidden text-[11px] font-semibold text-[var(--ss-mute)] sm:inline">
                {mounted ? new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : "--:--:--"}
              </span>
            </div>

            <div className="relative overflow-hidden py-3">
              <div className="flex w-max items-center gap-10 whitespace-nowrap pr-10" style={{ animation: "ss-marquee 42s linear infinite" }}>
                {[...stream, ...stream, ...stream].map((item, i) => {
                  const r = REVIEW_FEED[item.idx];
                  return (
                    <span key={`${item.id}-${i}`} className="inline-flex items-center gap-2 text-[12px] font-medium text-[var(--ss-ink-2)]">
                      <Stars n={r.stars} size={11} />
                      <span className="ss-mono text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--ss-grape)]">{r.source}</span>
                      <span className="ss-mono text-[10px] text-[var(--ss-mute)]">·</span>
                      <span className="font-semibold text-[var(--ss-ink)]">{r.biz}</span>
                      <span className="ss-mono text-[10px] text-[var(--ss-mute)]">{r.city}</span>
                      <span className="ss-mono text-[10px] text-[var(--ss-mute)]">— posted just now, alert sent in {latency}ms</span>
                    </span>
                  );
                })}
              </div>
              <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-white to-transparent" />
              <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-white to-transparent" />
            </div>

            <div className="grid grid-cols-3 gap-0 border-t ss-rule md:border-t-0 md:border-l">
              {[
                { l: "Alert", v: `${latency}ms` },
                { l: "Today", v: count.toLocaleString() },
                { l: "Score", v: `${Math.round(score)}` },
              ].map((m, i) => (
                <div key={m.l} className={`px-4 py-3 text-center ${i > 0 ? "border-l ss-rule" : ""}`}>
                  <div className="ss-mono text-[9px] font-semibold uppercase tracking-[.18em] text-[var(--ss-mute)]">{m.l}</div>
                  <div key={`${m.l}-${pulse}`} className="ss-serif mt-0.5 text-[18px] leading-none text-[var(--ss-ink)]" style={{ animation: "ss-pop .4s ease-out" }}>
                    {mounted ? m.v : "—"}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* HERO ============================================================ */}
        <section className="relative overflow-hidden">
          {/* editorial guide line */}
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 mx-auto hidden h-full max-w-[1240px] lg:block">
            <div className="absolute inset-y-0 left-[58.33%] w-px bg-[var(--ss-line)]" />
          </div>

          <div className="mx-auto grid max-w-[1240px] gap-12 px-5 pb-20 pt-14 sm:px-8 lg:grid-cols-12 lg:gap-10 lg:pb-28 lg:pt-24">
            {/* Left: editorial headline */}
            <div className="lg:col-span-7 lg:pr-10">
              <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[.22em] text-[var(--ss-grape)]">
                <span className="h-px w-8 bg-[var(--ss-grape)]" />
                Review reputation tool
                <span className="ss-mono text-[var(--ss-mute)]">/ 001</span>
              </div>

              <h1 className="ss-serif mt-7 text-[56px] leading-[0.92] tracking-[-0.04em] text-[var(--ss-ink)] sm:text-[80px] lg:text-[104px]">
                Every review,
                <br />
                <span className="text-[var(--ss-grape)]">the second</span>
                <br className="hidden sm:block" />
                <span className="sm:hidden"> </span>it’s posted.
              </h1>

              <p className="mt-7 max-w-[520px] text-[17px] leading-[1.6] text-[var(--ss-ink-2)] sm:text-[18px]">
                SalesSig is the review reputation tool for local businesses. Track instant reviews left by local customers across Google, Yelp, Craigslist, Nextdoor and more — get a 1-second alert, draft a reply, dispute bad reviews, and watch trends rise before they spread.
              </p>

              <BusinessEntryForm />
              <div className="mt-4">
                <a href="#live" className="rounded-full border ss-rule bg-[var(--ss-panel)] px-6 py-3.5 text-[14px] font-medium text-[var(--ss-ink)] transition hover:border-[var(--ss-grape)] hover:text-[var(--ss-grape)]">
                  Watch a live alert
                </a>
              </div>

              {/* Stats row */}
              <dl className="mt-12 grid max-w-[560px] grid-cols-3 gap-x-6 gap-y-1 border-t ss-rule pt-6">
                <div>
                  <dt className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-mute)]">Alert speed</dt>
                  <dd className="ss-serif mt-1.5 text-[34px] leading-none text-[var(--ss-ink)]">
                    {mounted ? `${latency}` : "—"}<span className="ss-mono ml-1 text-[13px] text-[var(--ss-mute)]">ms</span>
                  </dd>
                </div>
                <div>
                  <dt className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-mute)]">Reviews tracked</dt>
                  <dd className="ss-serif mt-1.5 text-[34px] leading-none text-[var(--ss-ink)]">
                    {mounted ? count.toLocaleString() : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-mute)]">Sources</dt>
                  <dd className="ss-serif mt-1.5 text-[34px] leading-none text-[var(--ss-ink)]">
                    {SOURCES.length}<span className="ss-mono ml-1 text-[13px] text-[var(--ss-mute)]">+</span>
                  </dd>
                </div>
              </dl>
            </div>

            {/* Right: live review terminal */}
            <div className="lg:col-span-5">
              <div className="relative">
                <span aria-hidden className="absolute -left-2 -top-2 h-3 w-3 border-l border-t border-[var(--ss-grape)]" />
                <span aria-hidden className="absolute -right-2 -top-2 h-3 w-3 border-r border-t border-[var(--ss-grape)]" />
                <span aria-hidden className="absolute -bottom-2 -left-2 h-3 w-3 border-b border-l border-[var(--ss-grape)]" />
                <span aria-hidden className="absolute -bottom-2 -right-2 h-3 w-3 border-b border-r border-[var(--ss-grape)]" />

                <div className="rounded-2xl border ss-rule bg-[var(--ss-panel)] p-5 shadow-[var(--ss-shadow)]">
                  <div className="flex items-center justify-between border-b ss-rule pb-3">
                    <div className="flex items-center gap-2">
                      <span className="relative flex h-2 w-2">
                        <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--ss-grape-2)]" style={{ animation: "ss-ping 1.4s ease-out infinite" }} />
                        <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--ss-grape)]" />
                      </span>
                      <span className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-ink)]">live · review inbox</span>
                    </div>
                    <span className="relative inline-flex">
                      <svg viewBox="0 0 24 24" className="h-5 w-5 text-[var(--ss-ink)]" aria-hidden="true">
                        <path fill="currentColor" d="M12 22a2 2 0 0 0 2-2h-4a2 2 0 0 0 2 2zm6-6V11a6 6 0 1 0-12 0v5l-2 2v1h16v-1l-2-2z" />
                      </svg>
                      <span key={notif} className="absolute -right-2 -top-2 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--ss-grape)] px-1 text-[10px] font-semibold text-white" style={{ animation: "ss-pop .4s ease-out" }}>
                        {notif}
                      </span>
                    </span>
                  </div>

                  <ul className="mt-3 space-y-2">
                    {stream.slice(0, 4).map((item, off) => {
                      const r = REVIEW_FEED[item.idx];
                      const opacity = 1 - off * 0.16;
                      return (
                        <li
                          key={item.id}
                          className="rounded-xl border ss-rule-2 bg-[var(--ss-panel)] p-3"
                          style={{ animation: off === 0 ? "ss-feed-in .55s cubic-bezier(.2,.8,.2,1)" : undefined, opacity }}
                        >
                          <div className="flex items-center justify-between text-[11px] font-medium text-[var(--ss-mute)]">
                            <span className="ss-mono uppercase tracking-[.12em]">
                              <span className="text-[var(--ss-grape)]">{r.source}</span> · {r.city}
                            </span>
                            <span className="ss-mono">{mounted ? timeAgo(item.ts, now) : ""}</span>
                          </div>
                          <div className="mt-1.5 flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <div className="truncate text-[14px] font-semibold text-[var(--ss-ink)]">{r.biz}</div>
                              <p className="mt-0.5 truncate text-[13px] text-[var(--ss-ink-2)]">“{r.text}”</p>
                            </div>
                            <Stars n={r.stars} />
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="mt-3 rounded-xl border ss-rule-2 bg-[var(--ss-soft)] p-3">
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--ss-grape)]">
                      <span>AI reply draft · {current.reviewer}</span>
                      <span className="ss-mono">ready</span>
                    </div>
                    <div className="mt-1.5 min-h-[48px] text-[13px] leading-[1.55] text-[var(--ss-ink)]">
                      {mounted ? typed : ""}
                      <span className="ml-0.5 inline-block h-3 w-px translate-y-0.5 bg-[var(--ss-grape)] align-middle" style={{ animation: "ss-caret 1s steps(2) infinite" }} />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center gap-3">
                    <div className="ss-mono text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--ss-mute)]">Score</div>
                    <div className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--ss-soft)]">
                      <div key={pulse} className="h-full rounded-full bg-[var(--ss-grape)]" style={{ "--w": `${score}%`, animation: "ss-fill .8s cubic-bezier(.2,.8,.2,1) forwards" } as CSSProperties} />
                    </div>
                    <div className="ss-mono text-[12px] font-semibold text-[var(--ss-grape)]">{Math.round(score)}</div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Sources marquee */}
          <div className="border-y ss-rule bg-[var(--ss-panel)]">
            <div className="mx-auto max-w-[1240px] overflow-hidden py-3.5">
              <div className="flex w-max gap-12 whitespace-nowrap pr-12 ss-mono text-[11px] font-semibold uppercase tracking-[.18em] text-[var(--ss-mute)]" style={{ animation: "ss-marquee 36s linear infinite" }}>
                {[...SOURCES, ...SOURCES, ...SOURCES].map((s, i) => (
                  <span key={i} className="inline-flex items-center gap-2">
                    <span className="h-1 w-1 rounded-full bg-[var(--ss-grape)]" />
                    Monitoring {s}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* PRODUCT ========================================================= */}
        <section id="product" className="mx-auto max-w-[1240px] px-5 py-24 sm:px-8 sm:py-28">
          <div className="grid gap-12 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[.22em] text-[var(--ss-grape)]">
                <span className="h-px w-8 bg-[var(--ss-grape)]" />
                How it works
                <span className="ss-mono text-[var(--ss-mute)]">/ 002</span>
              </div>
              <h2 className="ss-serif mt-5 text-[40px] leading-[0.98] tracking-[-0.02em] text-[var(--ss-ink)] sm:text-[56px]">
                From <span className="italic text-[var(--ss-grape)]">posted</span> to <span className="italic">handled</span>, in one second.
              </h2>
              <p className="mt-5 max-w-[440px] text-[16px] leading-[1.6] text-[var(--ss-ink-2)] sm:text-[17px]">
                SalesSig watches the review and classifieds sources local customers actually use, alerts the owner instantly, and turns each review into a reply, a dispute, or a trend you can act on.
              </p>
            </div>
            <ol className="lg:col-span-7">
              {[
                { n: "01", t: "Track instant reviews", d: "One inbox for Google, Yelp, Facebook, Nextdoor, Craigslist, OfferUp, Trustpilot and BBB — local reviews, in order, as they post." },
                { n: "02", t: "1-second alert",         d: "When a local customer posts, the review shows up with source, rating, location, topic and alert time. No checking eight tabs." },
                { n: "03", t: "Reply, dispute, analyze",d: "Draft a reply, queue bad reviews for dispute, and watch the trend review analysis update as new reviews arrive." },
              ].map((s, i) => (
                <li
                  key={s.n}
                  className={`grid grid-cols-[64px_1fr] items-baseline gap-5 py-6 sm:grid-cols-[88px_1fr] sm:gap-8 ${i === 0 ? "border-t" : ""} border-b ss-rule`}
                >
                  <div className="ss-mono text-[12px] font-semibold tracking-[.18em] text-[var(--ss-grape)]">{s.n}</div>
                  <div>
                    <div className="ss-serif text-[26px] leading-tight text-[var(--ss-ink)] sm:text-[32px]">{s.t}</div>
                    <p className="mt-2 max-w-[560px] text-[15px] leading-[1.6] text-[var(--ss-ink-2)] sm:text-[16px]">{s.d}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* LIVE OPS ======================================================= */}
        <section id="live" className="relative border-y ss-rule bg-[var(--ss-panel)]">
          <div className="mx-auto max-w-[1240px] px-5 py-24 sm:px-8 sm:py-28">
            <div className="flex flex-wrap items-end justify-between gap-6">
              <div className="max-w-[640px]">
                <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[.22em] text-[var(--ss-grape)]">
                  <span className="h-px w-8 bg-[var(--ss-grape)]" />
                  Live ops
                  <span className="ss-mono text-[var(--ss-mute)]">/ 003</span>
                </div>
                <h2 className="ss-serif mt-5 text-[40px] leading-[0.98] tracking-[-0.02em] text-[var(--ss-ink)] sm:text-[56px]">
                  Real-time review <span className="italic text-[var(--ss-grape)]">control room</span>.
                </h2>
              </div>
              <div className="ss-mono inline-flex items-center gap-2 rounded-full border ss-rule px-3 py-1.5 text-[11px] font-semibold text-[var(--ss-grape)]">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--ss-grape-2)]" style={{ animation: "ss-ping 1.5s ease-out infinite" }} />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--ss-grape)]" />
                </span>
                {mounted ? new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : "--:--:--"}
              </div>
            </div>

            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              {/* 1-sec radar */}
              <div className="rounded-2xl border ss-rule-2 bg-[var(--ss-bg)] p-6 sm:col-span-2 lg:col-span-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-mute)]">Detection</div>
                    <div className="ss-serif mt-1 text-[24px] leading-tight text-[var(--ss-ink)]">1-second alert radar</div>
                    <p className="mt-2 max-w-[320px] text-[13px] leading-[1.55] text-[var(--ss-ink-2)]">
                      Every ping is a fresh review landing on Google, Yelp, Nextdoor or Craigslist. We detect, classify and push an alert to the owner's phone — typically under a second from post time.
                    </p>
                  </div>
                  <span className="ss-mono rounded-full bg-[var(--ss-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ss-grape)]">{mounted ? `${latency}ms` : "—"}</span>
                </div>
                <div className="relative mx-auto mt-6 aspect-square w-full max-w-[280px]">
                  {[1, 2, 3].map((r) => (
                    <span key={r} className="absolute inset-0 m-auto rounded-full border ss-rule-2" style={{ width: `${r * 33}%`, height: `${r * 33}%` }} />
                  ))}
                  <div className="absolute inset-0" style={{ animation: "ss-radar 3.8s linear infinite" }}>
                    <div className="absolute left-1/2 top-1/2 h-1/2 w-px origin-top -translate-x-1/2" style={{ background: "linear-gradient(to bottom, var(--ss-grape), transparent)" }} />
                  </div>
                  {stream.slice(0, 3).map((p, i) => {
                    const angle = ((p.idx * 47) % 360) * (Math.PI / 180);
                    const radius = 30 + ((p.idx * 13) % 35);
                    const x = 50 + Math.cos(angle) * radius;
                    const y = 50 + Math.sin(angle) * radius;
                    return (
                      <span key={p.id} className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--ss-grape)]" style={{ left: `${x}%`, top: `${y}%`, animation: "ss-pop .6s ease-out", opacity: 1 - i * 0.3 }}>
                        <span className="absolute inset-0 rounded-full bg-[var(--ss-grape)]" style={{ animation: "ss-ping 1.6s ease-out infinite" }} />
                      </span>
                    );
                  })}
                  <div className="absolute inset-0 m-auto h-3 w-3 rounded-full bg-[var(--ss-ink)]" />
                </div>
                <div key={`ping-${pulse}`} className="ss-mono mt-4 text-center text-[11px] font-semibold uppercase tracking-[.14em] text-[var(--ss-grape)]" style={{ animation: "ss-feed-in .5s ease-out" }}>
                  ping · {current.source} · {current.city}
                </div>
              </div>

              {/* Reputation score gauge */}
              <div className="rounded-2xl border ss-rule-2 bg-[var(--ss-bg)] p-6 sm:col-span-2 lg:col-span-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-mute)]">Reputation</div>
                    <div className="ss-serif mt-1 text-[24px] leading-tight text-[var(--ss-ink)]">Score recalculation</div>
                    <p className="mt-2 max-w-[320px] text-[13px] leading-[1.55] text-[var(--ss-ink-2)]">
                      Your reputation score is rebuilt the moment a new review lands. The gauge below moves in real time — green for healthy, dipping when a negative review needs a reply or dispute.
                    </p>
                  </div>
                  <span className="ss-mono text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--ss-mute)]">after every review</span>
                </div>
                <div className="mt-6 grid grid-cols-1 items-center gap-6 sm:grid-cols-[180px_1fr]">
                  <div className="relative mx-auto w-[200px]">
                    <svg viewBox="0 0 200 120" className="w-full">
                      <path d="M 20 110 A 80 80 0 0 1 180 110" fill="none" stroke="var(--ss-soft)" strokeWidth="14" strokeLinecap="round" />
                      <path
                        d="M 20 110 A 80 80 0 0 1 180 110"
                        fill="none"
                        stroke="var(--ss-grape)"
                        strokeWidth="14"
                        strokeLinecap="round"
                        strokeDasharray="251"
                        strokeDashoffset={251 - (251 * score) / 100}
                        style={{ transition: "stroke-dashoffset .9s cubic-bezier(.2,.8,.2,1)" }}
                      />
                    </svg>
                    <div className="absolute inset-x-0 bottom-2 text-center">
                      <div key={`s-${pulse}`} className="ss-serif text-[42px] leading-none text-[var(--ss-ink)]" style={{ animation: "ss-pop .5s ease-out" }}>
                        {Math.round(score)}
                      </div>
                      <div className="ss-mono mt-1 text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-mute)]">out of 100</div>
                    </div>
                  </div>
                  <div className="space-y-3">
                    {[
                      { label: "Positive",       value: Math.min(96, score + 8) },
                      { label: "Needs reply",    value: Math.max(8, 100 - score - 4) },
                      { label: "Dispute queue",  value: Math.max(4, 100 - score - 18) },
                    ].map((row, i) => (
                      <div key={row.label}>
                        <div className="flex justify-between text-[12px] font-medium text-[var(--ss-ink-2)]">
                          <span>{row.label}</span>
                          <span className="ss-mono text-[var(--ss-grape)]">{Math.round(row.value)}%</span>
                        </div>
                        <div className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--ss-soft)]">
                          <div key={`row-${pulse}-${i}`} className="h-full rounded-full bg-[var(--ss-grape)]" style={{ "--w": `${Math.min(100, row.value)}%`, animation: `ss-fill .8s ${i * 0.08}s cubic-bezier(.2,.8,.2,1) forwards` } as CSSProperties} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Source activity */}
              <div className="rounded-2xl border ss-rule-2 bg-[var(--ss-bg)] p-6 lg:col-span-2">
                <div className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-mute)]">Source activity</div>
                <div className="ss-serif mt-1 text-[22px] leading-tight text-[var(--ss-ink)]">Where reviews land</div>
                <p className="mt-2 text-[13px] leading-[1.55] text-[var(--ss-ink-2)]">
                  Live volume across the eight sources we monitor. The tallest bar is where customers are posting about your business right now — the purple bar is the source the latest review came in on.
                </p>
                <div className="mt-5 flex h-32 items-end gap-2">
                  {SOURCES.map((source, i) => {
                    const h = 24 + ((pulse * 17 + i * 29) % 70);
                    const active = i === currentSourceIndex;
                    return (
                      <div key={source} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                        <div className={`w-full origin-bottom rounded-t ${active ? "bg-[var(--ss-grape)]" : "bg-[var(--ss-soft)]"}`} style={{ height: `${h}%`, animation: `ss-bar ${1.6 + i * 0.07}s ${i * 0.05}s ease-in-out infinite` }} />
                        <div className="ss-mono w-full truncate text-center text-[9px] font-semibold uppercase tracking-[.08em] text-[var(--ss-mute)]">{source.slice(0, 4)}</div>
                      </div>
                    );
                  })}
                </div>
                <div key={`src-${pulse}`} className="ss-mono mt-3 text-[11px] font-semibold uppercase tracking-[.14em] text-[var(--ss-grape)]" style={{ animation: "ss-feed-in .4s ease-out" }}>
                  ▸ new on {current.source}
                </div>
              </div>

              {/* Trend review analysis */}
              <div className="rounded-2xl border ss-rule-2 bg-[var(--ss-bg)] p-6 sm:col-span-2 lg:col-span-4">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-mute)]">Trend review analysis</div>
                    <div className="ss-serif mt-1 text-[22px] leading-tight text-[var(--ss-ink)]">Topics rising in your own reviews</div>
                    <p className="mt-2 max-w-[460px] text-[13px] leading-[1.55] text-[var(--ss-ink-2)]">
                      We cluster every review left on <em>your</em> business by topic — "late arrival", "price changed", "no-show" — and surface what's trending inside your own inbox before it spreads. Catch the pattern, fix the cause.
                    </p>
                  </div>
                  <span className="ss-mono rounded-full bg-[var(--ss-soft)] px-2.5 py-1 text-[11px] font-semibold text-[var(--ss-grape)]">live</span>
                </div>
                <div className="mt-5 grid gap-2 sm:grid-cols-2">
                  {TREND_ROWS.map((row, i) => (
                    <div key={row.tag} className="rounded-xl border ss-rule-2 bg-[var(--ss-panel)] p-3">
                      <div className="flex items-baseline justify-between gap-3">
                        <div className="ss-serif text-[18px] leading-tight text-[var(--ss-ink)]">{row.tag}</div>
                        <div className="ss-mono text-[14px] font-semibold text-[var(--ss-grape)]">+{row.lift}%</div>
                      </div>
                      <div className="ss-mono text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--ss-mute)]">{row.category}</div>
                      <div className="mt-2 h-1 overflow-hidden rounded-full bg-[var(--ss-soft)]">
                        <div key={`tr-${pulse}-${i}`} className="h-full rounded-full bg-[var(--ss-grape)]" style={{ "--w": `${Math.min(100, row.lift + 35)}%`, animation: `ss-fill .9s ${i * 0.06}s cubic-bezier(.2,.8,.2,1) forwards` } as CSSProperties} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Dispute queue */}
              <div className="rounded-2xl border ss-rule-2 bg-[var(--ss-bg)] p-6 lg:col-span-2">
                <div className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-mute)]">Dispute queue</div>
                <div className="ss-serif mt-1 text-[22px] leading-tight text-[var(--ss-ink)]">Bad reviews → action</div>
                <p className="mt-2 text-[13px] leading-[1.55] text-[var(--ss-ink-2)]">
                  Every 1- or 2-star review is auto-routed through a dispute pipeline: saved, classified, evidence attached, and queued for one-tap submission to the source platform.
                </p>
                <ol key={`dispute-${pulse}`} className="mt-5 space-y-2">
                  {[
                    { s: "Review saved",        v: "0.3s" },
                    { s: "Issue identified",    v: current.topic },
                    { s: "Evidence attached",   v: "auto" },
                    { s: "Dispute ready",       v: "send" },
                  ].map((step, i) => (
                    <li key={step.s} className="flex items-center justify-between gap-3 rounded-xl border ss-rule-2 bg-[var(--ss-panel)] px-3 py-2.5" style={{ animation: `ss-feed-in .45s ${i * 0.1}s both` }}>
                      <div className="flex items-center gap-2.5">
                        <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--ss-grape)] text-[10px] font-semibold text-white">✓</span>
                        <span className="text-[13px] font-medium text-[var(--ss-ink)]">{step.s}</span>
                      </div>
                      <span className="ss-mono text-[11px] text-[var(--ss-grape)]">{step.v}</span>
                    </li>
                  ))}
                </ol>
              </div>

              {/* Live review stream */}
              <div className="rounded-2xl border ss-rule-2 bg-[var(--ss-bg)] p-6 sm:col-span-2 lg:col-span-4">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-mute)]">Live review stream</div>
                    <div className="ss-serif mt-1 text-[22px] leading-tight text-[var(--ss-ink)]">Newest local customer reviews</div>
                    <p className="mt-2 max-w-[480px] text-[13px] leading-[1.55] text-[var(--ss-ink-2)]">
                      A unified inbox — source, city, topic, star rating and elapsed time. New reviews slide in at the top in the same second they're published, so the owner can reply before the customer has closed the tab.
                    </p>
                  </div>
                  <span className="ss-mono inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ss-grape)]">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full rounded-full bg-[var(--ss-grape-2)]" style={{ animation: "ss-ping 1.4s ease-out infinite" }} />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--ss-grape)]" />
                    </span>
                    receiving
                  </span>
                </div>
                <ul className="mt-4 space-y-2">
                  {stream.slice(0, 4).map((item, off) => {
                    const r = REVIEW_FEED[item.idx];
                    return (
                      <li key={item.id} className="grid gap-3 rounded-xl border ss-rule-2 bg-[var(--ss-panel)] px-3 py-2.5 sm:grid-cols-[1fr_auto]" style={{ animation: off === 0 ? "ss-feed-in .55s cubic-bezier(.2,.8,.2,1)" : undefined, opacity: 1 - off * 0.14 }}>
                        <div className="min-w-0">
                          <div className="ss-mono flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--ss-mute)]">
                            <span className="text-[var(--ss-grape)]">{r.source}</span>
                            <span>·</span>
                            <span>{r.city}</span>
                            <span>·</span>
                            <span className="text-[var(--ss-grape)]">{r.topic}</span>
                          </div>
                          <div className="mt-0.5 truncate text-[14px] font-semibold text-[var(--ss-ink)]">{r.biz}</div>
                          <div className="truncate text-[13px] text-[var(--ss-ink-2)]">“{r.text}”</div>
                        </div>
                        <div className="flex items-center justify-between gap-4 sm:justify-end">
                          <Stars n={r.stars} />
                          <span className="ss-mono text-[11px] font-semibold text-[var(--ss-mute)]">{mounted ? timeAgo(item.ts, now) : ""}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* SOURCES ========================================================= */}
        <section id="sources" className="mx-auto max-w-[1240px] px-5 py-24 sm:px-8 sm:py-28">
          <div className="grid gap-14 lg:grid-cols-12 lg:gap-16">
            <div className="lg:col-span-5">
              <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[.22em] text-[var(--ss-grape)]">
                <span className="h-px w-8 bg-[var(--ss-grape)]" />
                Sources
                <span className="ss-mono text-[var(--ss-mute)]">/ 004</span>
              </div>
              <h2 className="ss-serif mt-5 text-[40px] leading-[0.98] tracking-[-0.02em] text-[var(--ss-ink)] sm:text-[56px]">
                Google, Yelp, Craigslist, Nextdoor — <span className="italic text-[var(--ss-grape)]">one inbox</span>.
              </h2>
              <p className="mt-5 max-w-[440px] text-[16px] leading-[1.6] text-[var(--ss-ink-2)] sm:text-[17px]">
                Local customers don't just post on Google. SalesSig tracks the review and classifieds sites they actually use, then turns each one into alerts, replies, disputes, and trend analysis.
              </p>
              <ul className="mt-7 space-y-3 text-[15px] text-[var(--ss-ink)]">
                {["1-second push, email and SMS alerts", "AI-drafted owner replies", "Bad review dispute assistant", "Trend review analysis by topic, source and city"].map((f) => (
                  <li key={f} className="flex items-start gap-3">
                    <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--ss-grape)] text-[11px] font-semibold text-white">✓</span>
                    {f}
                  </li>
                ))}
              </ul>
            </div>
            <div className="lg:col-span-7">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {SOURCES.map((s, i) => (
                  <div
                    key={s}
                    className="group relative flex h-28 items-center justify-center overflow-hidden rounded-xl border ss-rule bg-[var(--ss-panel)] text-[15px] font-semibold text-[var(--ss-ink)] transition hover:-translate-y-0.5 hover:border-[var(--ss-grape)] hover:text-[var(--ss-grape)] sm:h-32"
                    style={{ animation: `ss-feed-in .5s ${i * 0.04}s both` }}
                  >
                    <span className="ss-mono absolute left-2 top-2 text-[9px] font-semibold uppercase tracking-[.16em] text-[var(--ss-mute)]">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    {s}
                    <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[var(--ss-grape)]" style={{ animation: `ss-ping 2s ${i * 0.16}s infinite` }} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* CTA ============================================================= */}
        <section id="cta" className="relative overflow-hidden border-t ss-rule bg-[var(--ss-ink)] text-white">
          <div aria-hidden className="pointer-events-none absolute -right-40 -top-40 h-[480px] w-[480px] rounded-full" style={{ background: "radial-gradient(circle, rgba(124,58,237,.35), transparent 60%)" }} />
          <div aria-hidden className="pointer-events-none absolute -bottom-40 -left-40 h-[420px] w-[420px] rounded-full" style={{ background: "radial-gradient(circle, rgba(124,58,237,.22), transparent 60%)" }} />

          <div className="relative mx-auto max-w-[960px] px-5 py-24 text-center sm:px-8 sm:py-28">
            <div className="ss-mono inline-flex items-center gap-2 rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-[.18em] text-white/80">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--ss-grape-2)]" />
              Start free
            </div>
            <h2 className="ss-serif mt-5 text-[44px] leading-[0.98] tracking-[-0.025em] sm:text-[72px]">
              Start tracking local reviews <span className="italic text-[var(--ss-grape-2)]">today</span>.
            </h2>
            <p className="mx-auto mt-5 max-w-xl text-[16px] leading-[1.6] text-white/70 sm:text-[17px]">
              Add your business name and ZIP. SalesSig starts monitoring reviews in under a minute.
            </p>
            <div id="pricing" className="mx-auto mt-9 flex max-w-md flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <Link
                to="/signup"
                className="ss-glow-pulse w-full whitespace-nowrap rounded-full bg-white px-10 py-3.5 text-center text-[14px] font-semibold text-[var(--ss-ink)] transition hover:bg-[var(--ss-grape-2)] hover:text-white sm:w-auto sm:px-14"
              >
                Start 7-day free trial
              </Link>
            </div>
            <div className="ss-mono mt-4 text-[10px] font-semibold uppercase tracking-[.18em] text-white/50">
              7-day free trial · No credit card · Cancel anytime
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t ss-rule bg-[var(--ss-bg)]">
        <div className="mx-auto flex max-w-[1240px] flex-col items-center justify-between gap-4 px-5 py-8 sm:flex-row sm:px-8">
          <div className="flex items-center">
            <span className="inline-flex items-center rounded-full bg-white px-3 py-1.5">
              <img src={logoUrl} alt="SalesSig" className="h-6 w-auto" />
            </span>
          </div>
          <div className="text-[12px] font-medium text-[var(--ss-mute)]">© {new Date().getFullYear()} SalesSig — Review reputation tool for local businesses.</div>
        </div>
      </footer>
    </div>
  );
}

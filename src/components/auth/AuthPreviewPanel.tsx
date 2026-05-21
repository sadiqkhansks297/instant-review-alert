import { useEffect, useState } from "react";

const PREVIEW_REVIEWS = [
  { source: "Google", stars: 1, biz: "Mike's Plumbing", text: "Two hours late, no call." },
  { source: "Yelp", stars: 5, biz: "Rosa's Salon", text: "Best cut in years." },
  { source: "Nextdoor", stars: 2, biz: "Joe's Auto", text: "Quoted $200, paid $580." },
];

const SOURCES = ["Google", "Yelp", "Nextdoor", "Craigslist", "Facebook", "Trustpilot"];

export function AuthPreviewPanel() {
  const [idx, setIdx] = useState(0);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const id = setInterval(() => setIdx((i) => (i + 1) % PREVIEW_REVIEWS.length), 3500);
    return () => clearInterval(id);
  }, []);

  const r = PREVIEW_REVIEWS[idx];
  const trialPct = mounted ? 14 : 0;

  return (
    <div className="relative flex h-full min-h-[420px] flex-col justify-center p-8 lg:p-12">
      <div className="ss-bracket-frame ss-card-glass relative p-6 shadow-[var(--ss-elev-3)]">
        <div className="flex items-center justify-between border-b ss-rule pb-3">
          <span className="ss-mono text-[10px] font-semibold uppercase tracking-[.18em] text-[var(--ss-ink)]">
            Live · review radar
          </span>
          <span className="relative flex h-2 w-2">
            <span
              className="absolute inline-flex h-full w-full rounded-full bg-[var(--ss-grape-2)]"
              style={{ animation: "ss-ping 1.8s ease-out infinite" }}
            />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--ss-grape)]" />
          </span>
        </div>

        <div className="relative mx-auto mt-8 aspect-square w-full max-w-[220px]">
          {[1, 2, 3].map((ring) => (
            <span
              key={ring}
              className="absolute inset-0 m-auto rounded-full border ss-rule-2 opacity-60"
              style={{ width: `${ring * 33}%`, height: `${ring * 33}%` }}
            />
          ))}
          <div className="absolute inset-0 opacity-40" style={{ animation: "ss-radar-slow 8s linear infinite" }}>
            <div
              className="absolute left-1/2 top-1/2 h-1/2 w-px origin-top -translate-x-1/2"
              style={{ background: "linear-gradient(to bottom, var(--ss-grape), transparent)" }}
            />
          </div>
          <div className="absolute inset-0 m-auto h-3 w-3 rounded-full bg-[var(--ss-ink)]" />
        </div>

        <article
          key={idx}
          className="mt-6 rounded-xl border ss-rule-2 bg-white/80 p-4"
          style={{ animation: "ss-feed-in .5s cubic-bezier(.2,.8,.2,1)" }}
        >
          <div className="ss-mono text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--ss-grape)]">
            {r.source} · just now
          </div>
          <div className="mt-1 text-[15px] font-semibold text-[var(--ss-ink)]">{r.biz}</div>
          <p className="mt-1 text-[13px] text-[var(--ss-ink-2)]">"{r.text}"</p>
        </article>

        <div className="mt-5">
          <div className="flex justify-between ss-mono text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--ss-mute)]">
            <span>Trial progress</span>
            <span className="text-[var(--ss-grape)]">Day 1 of 7</span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--ss-soft)]">
            <div
              className="h-full rounded-full bg-[var(--ss-grape)]"
              style={{ "--w": `${trialPct}%`, animation: "ss-fill 1s cubic-bezier(.2,.8,.2,1) forwards" } as React.CSSProperties}
            />
          </div>
        </div>
      </div>

      <div className="relative mt-6 overflow-hidden py-2">
        <div
          className="flex w-max gap-10 whitespace-nowrap ss-mono text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--ss-mute)]"
          style={{ animation: "ss-marquee 32s linear infinite" }}
        >
          {[...SOURCES, ...SOURCES].map((s, i) => (
            <span key={`${s}-${i}`} className="inline-flex items-center gap-2">
              <span className="h-1 w-1 rounded-full bg-[var(--ss-grape)]" />
              Monitoring {s}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

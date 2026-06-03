import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Building2, Radar } from "lucide-react";

export function BusinessEntryForm() {
  const navigate = useNavigate();
  const [name, setName] = useState("");

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    navigate({
      to: "/app",
      search: { businessName: name.trim() },
    });
  }

  return (
    <form onSubmit={submit} className="mt-9 w-full max-w-lg space-y-3">
      <div className="flex flex-1 items-center gap-2 rounded-full border ss-rule bg-white px-4 py-3 shadow-[var(--ss-shadow)]">
        <Building2 className="h-4 w-4 shrink-0 text-[var(--ss-mute)]" />
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Business or brand name"
          className="min-w-0 flex-1 bg-transparent text-[14px] outline-none"
          required
        />
      </div>
      <button
        type="submit"
        className="group relative inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-full bg-[var(--ss-ink)] px-6 py-3.5 text-[14px] font-medium text-white shadow-[var(--ss-shadow)] sm:w-auto"
      >
        <Radar className="h-4 w-4" style={{ animation: "ss-radar 10s linear infinite" }} />
        Start monitoring reviews
        <span aria-hidden className="ml-1 inline-block transition-transform group-hover:translate-x-0.5">
          →
        </span>
        <span
          className="pointer-events-none absolute inset-y-0 -left-1/3 w-1/3 bg-gradient-to-r from-transparent via-white/25 to-transparent"
          style={{ animation: "ss-shimmer 3.6s ease-in-out infinite" }}
        />
      </button>
    </form>
  );
}

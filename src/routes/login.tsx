import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { redirectIfAuthenticated } from "@/lib/auth-guard";
import { parseAppNext } from "@/lib/nav";
import { ensureProfile, fetchProfile } from "@/lib/profiles";
import { supabase, supabaseConfigured } from "@/lib/supabase";

const loginSearchSchema = z.object({
  next: z.string().optional(),
});

export const Route = createFileRoute("/login")({
  validateSearch: loginSearchSchema,
  beforeLoad: async ({ search }) => {
    await redirectIfAuthenticated(search.next);
  },
  component: LoginPage,
});

function LoginPage() {
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setError("Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable auth.");
      return;
    }
    setSubmitting(true);
    setError("");

    const { data, error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) {
      setError(err.message);
      setSubmitting(false);
      return;
    }

    if (data.user) {
      const existing = await fetchProfile(data.user.id);
      if (!existing) {
        await ensureProfile(data.user.id, email);
      }
    }

    navigate(parseAppNext(next));
    setSubmitting(false);
  }

  return (
    <AuthSplitLayout
      eyebrow="Welcome back · 006"
      title={
        <>
          Log in to your
          <br />
          <span className="text-[var(--ss-grape)]">monitor.</span>
        </>
      }
      subtitle="Pick up where you left off — alerts, micro-themes, and live review feed."
      footer={
        <p className="text-sm text-[var(--ss-mute)]">
          No account?{" "}
          <Link to="/signup" search={next ? { next } : {}} className="font-semibold text-[var(--ss-grape)]">
            Start free trial
          </Link>
        </p>
      }
    >
      {!supabaseConfigured && (
        <p className="mb-4 text-sm text-amber-700">Supabase auth env vars not configured.</p>
      )}

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="ss-mono mb-1.5 block text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--ss-mute)]">
            Email
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@business.com"
            className="w-full rounded-full border ss-rule bg-white px-4 py-3 text-sm shadow-[var(--ss-elev-1)] outline-none transition focus:border-[var(--ss-grape)]"
            required
          />
        </div>
        <div>
          <label className="ss-mono mb-1.5 block text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--ss-mute)]">
            Password
          </label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Your password"
            className="w-full rounded-full border ss-rule bg-white px-4 py-3 text-sm shadow-[var(--ss-elev-1)] outline-none transition focus:border-[var(--ss-grape)]"
            required
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button type="submit" disabled={submitting} className="ss-btn-primary ss-mag w-full disabled:opacity-60">
          {submitting ? "Signing in…" : "Log in"}
        </button>
      </form>
    </AuthSplitLayout>
  );
}

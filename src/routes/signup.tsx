import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { TrialBadge } from "@/components/auth/TrialBadge";
import { redirectIfAuthenticated } from "@/lib/auth-guard";
import { parseAppNext } from "@/lib/nav";
import { ensureProfile } from "@/lib/profiles";
import { supabase, supabaseConfigured } from "@/lib/supabase";

const signupSearchSchema = z.object({
  next: z.string().optional(),
});

export const Route = createFileRoute("/signup")({
  validateSearch: signupSearchSchema,
  beforeLoad: async ({ search }) => {
    await redirectIfAuthenticated(search.next);
  },
  component: SignupPage,
});

function SignupPage() {
  const navigate = useNavigate();
  const { next } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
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

    const { data, error: err } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { full_name: fullName.trim() || null } },
    });

    const looksLikeRateLimit = err?.message?.toLowerCase().includes("rate limit");
    const looksLikeAlreadyExists = err?.message?.toLowerCase().includes("already");

    if (err && (looksLikeRateLimit || looksLikeAlreadyExists)) {
      const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (!signInErr && signInData.user) {
        await ensureProfile(signInData.user.id, email, fullName.trim() || undefined);
        navigate(parseAppNext(next));
        setSubmitting(false);
        return;
      }
      setError(
        signInErr?.message ||
          "Couldn't auto-sign-in. Disable email confirmation in Supabase → Auth → Email, or try a different email.",
      );
      setSubmitting(false);
      return;
    }

    if (err) {
      setError(err.message);
      setSubmitting(false);
      return;
    }

    const user = data.user ?? data.session?.user;
    if (user) {
      await ensureProfile(user.id, email, fullName.trim() || undefined);
    }

    if (!data.session) {
      const { data: signInData, error: signInErr } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInErr || !signInData.user) {
        setError(
          "Account created but Supabase requires email confirmation. Disable 'Confirm email' in Auth → Email provider, or check your inbox.",
        );
        setSubmitting(false);
        return;
      }
    }

    navigate(parseAppNext(next));
    setSubmitting(false);
  }

  return (
    <AuthSplitLayout
      eyebrow="Start free · 005"
      title={
        <>
          Seven days.
          <br />
          <span className="text-[var(--ss-grape)]">Every review.</span>
        </>
      }
      subtitle="Create your account to unlock the review monitor. No credit card — cancel anytime."
      footer={
        <p className="text-sm text-[var(--ss-mute)]">
          Have an account?{" "}
          <Link to="/login" search={next ? { next } : {}} className="font-semibold text-[var(--ss-grape)]">
            Log in
          </Link>
        </p>
      }
    >
      {!supabaseConfigured && (
        <p className="mb-4 text-sm text-amber-700">Supabase auth env vars not configured.</p>
      )}

      <div className="mb-6">
        <TrialBadge profile={null} variant="hero" />
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="ss-mono mb-1.5 block text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--ss-mute)]">
            Full name
          </label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Alex Rivera"
            className="w-full rounded-full border ss-rule bg-white px-4 py-3 text-sm shadow-[var(--ss-elev-1)] outline-none transition focus:border-[var(--ss-grape)]"
          />
        </div>
        <div>
          <label className="ss-mono mb-1.5 block text-[10px] font-semibold uppercase tracking-[.16em] text-[var(--ss-mute)]">
            Work email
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
            placeholder="6+ characters"
            minLength={6}
            className="w-full rounded-full border ss-rule bg-white px-4 py-3 text-sm shadow-[var(--ss-elev-1)] outline-none transition focus:border-[var(--ss-grape)]"
            required
          />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="ss-btn-primary ss-mag ss-glow-pulse w-full disabled:opacity-60"
        >
          {submitting ? "Creating account…" : "Start 7-day free trial"}
        </button>
        <p className="ss-mono text-center text-[10px] font-semibold uppercase tracking-[.14em] text-[var(--ss-mute)]">
          7-day free trial · no credit card
        </p>
      </form>
    </AuthSplitLayout>
  );
}

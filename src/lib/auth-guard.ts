import { redirect } from "@tanstack/react-router";
import { supabase } from "@/lib/supabase";
import { parseAppNext } from "@/lib/nav";

export async function requireSession(nextHref?: string) {
  if (!supabase) {
    throw redirect({
      to: "/signup",
      search: nextHref ? { next: nextHref } : {},
    });
  }

  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    throw redirect({
      to: "/signup",
      search: nextHref ? { next: nextHref } : {},
    });
  }

  return data.session;
}

export async function redirectIfAuthenticated(nextHref?: string) {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (data.session) {
    throw redirect(parseAppNext(nextHref));
  }
  return null;
}

import { supabase } from "@/lib/supabase";
import type { Profile } from "@/lib/trial";

export async function fetchProfile(userId: string): Promise<Profile | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) {
    console.warn("[profiles] fetch:", error.message);
    return null;
  }
  return data as Profile | null;
}

export async function ensureProfile(userId: string, email: string, fullName?: string): Promise<Profile | null> {
  if (!supabase) return null;

  const existing = await fetchProfile(userId);
  if (existing) return existing;

  const { data, error } = await supabase
    .from("profiles")
    .insert({
      id: userId,
      email,
      full_name: fullName ?? null,
      trial_started_at: new Date().toISOString(),
      plan: "trial",
    })
    .select()
    .single();

  if (error) {
    console.warn("[profiles] insert:", error.message);
    return null;
  }
  return data as Profile;
}

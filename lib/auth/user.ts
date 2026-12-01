import { createUserSupabase, SupabaseConfigError } from "@/lib/supabase/server";

export type AuthUser = {
  id: string;
  email: string;
};

export async function currentUser(): Promise<AuthUser | null> {
  try {
    const supabase = await createUserSupabase();
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims?.sub) return null;
    const email = typeof data.claims.email === "string" ? data.claims.email : "";
    return { id: data.claims.sub, email };
  } catch (error) {
    if (error instanceof SupabaseConfigError) return null;
    return null;
  }
}

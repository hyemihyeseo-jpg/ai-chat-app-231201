import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export class SupabaseConfigError extends Error {
  constructor() {
    super("SUPABASE_CONFIG");
    this.name = "SupabaseConfigError";
  }
}

let client: SupabaseClient | null = null;

export function createSupabase(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLIC_KEY?.trim();
  if (!url || !key) throw new SupabaseConfigError();
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}

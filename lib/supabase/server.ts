import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { supabasePublicConfig, SupabaseConfigError } from "@/lib/supabase/env";

export { SupabaseConfigError };

let client: SupabaseClient | null = null;

export function createSupabase(): SupabaseClient {
  if (client) return client;
  const config = supabasePublicConfig();
  if (!config) throw new SupabaseConfigError();
  client = createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  return client;
}

export async function createUserSupabase(): Promise<SupabaseClient> {
  const config = supabasePublicConfig();
  if (!config) throw new SupabaseConfigError();
  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Server Components cannot write cookies. The proxy refreshes the session.
        }
      },
    },
  });
}

"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabasePublicConfig, SupabaseConfigError } from "@/lib/supabase/env";

let client: SupabaseClient | null = null;

export function createBrowserSupabase(): SupabaseClient {
  if (client) return client;
  const config = supabasePublicConfig();
  if (!config) throw new SupabaseConfigError();
  client = createBrowserClient(config.url, config.key);
  return client;
}

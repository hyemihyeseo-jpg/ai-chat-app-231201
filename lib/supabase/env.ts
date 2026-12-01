export class SupabaseConfigError extends Error {
  constructor() {
    super("SUPABASE_CONFIG");
    this.name = "SupabaseConfigError";
  }
}

export function supabasePublicConfig(): { url: string; key: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLIC_KEY?.trim();
  if (!url || !key) return null;
  return { url, key };
}

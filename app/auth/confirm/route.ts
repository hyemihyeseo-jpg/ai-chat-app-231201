import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { type EmailOtpType } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { supabasePublicConfig } from "@/lib/supabase/env";

const OTP_TYPES = ["signup", "invite", "magiclink", "recovery", "email", "email_change"] as const;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const response = NextResponse.redirect(new URL("/login?error=confirm", url.origin));
  const config = supabasePublicConfig();
  if (!config) return response;

  const cookieStore = await cookies();
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[], headers: Record<string, string>) {
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        for (const [name, value] of Object.entries(headers)) {
          if (value) response.headers.set(name, value);
        }
      },
    },
  });

  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const confirmed = await confirm(supabase, code, tokenHash, type);
  if (confirmed) response.headers.set("location", new URL("/", url.origin).toString());
  return response;
}

async function confirm(
  supabase: ReturnType<typeof createServerClient>,
  code: string | null,
  tokenHash: string | null,
  type: string | null,
): Promise<boolean> {
  try {
    if (code) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      return !error;
    }
    if (tokenHash && isOtpType(type)) {
      const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
      return !error;
    }
  } catch {
    return false;
  }
  return false;
}

function isOtpType(value: string | null): value is EmailOtpType {
  return value !== null && (OTP_TYPES as readonly string[]).includes(value);
}

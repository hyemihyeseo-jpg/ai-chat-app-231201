import { connection } from "next/server";
import { currentUser } from "@/lib/auth/user";

const UA = "ai-chat-app/0.1 (localhost; place thumbnails)";
const QUERY = /^[\p{L}\p{N}][\p{L}\p{N}\s.'’&,()-]{0,119}$/u;
const HANGUL = /[\u3131-\u318E\uAC00-\uD7A3]/;
const cache = new Map<string, string | null>();

export async function GET(request: Request) {
  await connection();
  const user = await currentUser();
  if (!user) return Response.json({ src: null }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (!QUERY.test(query)) return Response.json({ src: null });

  const key = `2:${query.toLocaleLowerCase("en")}`;
  const cached = cache.get(key);
  if (cached !== undefined) return Response.json({ src: cached }, { headers: cacheHeaders() });

  const src = await findThumb(query);
  if (src) remember(key, src);
  return Response.json({ src }, { headers: cacheHeaders() });
}

async function findThumb(query: string): Promise<string | null> {
  const signal = AbortSignal.timeout(6_000);
  const lang = HANGUL.test(query) ? "ko" : "en";
  const found = await wikiThumb(lang, query, signal);
  if (found) return found;
  return wikiThumb(lang === "en" ? "ko" : "en", query, signal);
}

async function wikiThumb(lang: "en" | "ko", query: string, signal: AbortSignal): Promise<string | null> {
  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&generator=search&gsrnamespace=0&gsrlimit=1` +
    `&gsrsearch=${encodeURIComponent(query)}&prop=pageimages&piprop=thumbnail&pithumbsize=480&format=json`;
  return firstThumb(await getJson(url, signal));
}

function firstThumb(body: unknown): string | null {
  if (!isRecord(body) || !isRecord(body.query) || !isRecord(body.query.pages)) return null;
  const pages = Object.values(body.query.pages).filter(isRecord);
  pages.sort((a, b) => Number(a.index ?? 99) - Number(b.index ?? 99));
  for (const page of pages) {
    if (!isRecord(page.thumbnail)) continue;
    const src = safeImage(page.thumbnail.source);
    if (src) return src;
  }
  return null;
}

async function getJson(url: string, signal: AbortSignal): Promise<unknown> {
  try {
    const response = await fetch(url, {
      signal,
      headers: { accept: "application/json", "user-agent": UA, "api-user-agent": UA },
    });
    if (!response.ok) return null;
    return (await response.json()) as unknown;
  } catch {
    return null;
  }
}

const IMAGE_HOSTS = new Set(["upload.wikimedia.org", "thumb.wikimedia.org"]);

function safeImage(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 800) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !IMAGE_HOSTS.has(url.hostname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function remember(key: string, src: string | null) {
  if (cache.size >= 200) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, src);
}

function cacheHeaders(): HeadersInit {
  return { "Cache-Control": "public, max-age=86400" };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

import { connection } from "next/server";
import { parseSession, serializeSession } from "@/lib/chat/storage";
import { loadChatRecord, replaceChatSession } from "@/lib/chat/session-db";
import { jsonResult, readJsonBody } from "@/lib/inspector/request-body";
import { SupabaseConfigError } from "@/lib/supabase/server";

const MAX_BODY = 5_500_000;

export async function GET() {
  await connection();
  try {
    const record = await loadChatRecord();
    const session = record === null ? null : parseSession(record);
    return jsonResult({ session: session ? serializeSession(session) : null });
  } catch (error) {
    return storageError(error);
  }
}

export async function PUT(request: Request) {
  await connection();
  const body = await readJsonBody(request, MAX_BODY);
  if (!body.ok) return jsonResult({ ok: false, error: body.error }, body.status);

  const session = parseSession(body.value);
  if (!session) return jsonResult({ ok: false, error: "대화 형식이 올바르지 않습니다." }, 400);

  try {
    await replaceChatSession(serializeSession(session));
    return jsonResult({ ok: true });
  } catch (error) {
    return storageError(error);
  }
}

function storageError(error: unknown): Response {
  if (error instanceof SupabaseConfigError) {
    return jsonResult({ ok: false, error: "Supabase 설정이 없습니다." }, 500);
  }
  console.error(error instanceof Error ? error.message : "chat storage failed");
  return jsonResult({ ok: false, error: "대화를 저장소에서 처리하지 못했습니다." }, 502);
}

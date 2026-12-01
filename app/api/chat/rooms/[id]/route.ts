import { connection } from "next/server";
import { roomWriteError, storageError, unauthorized } from "@/lib/chat/api-response";
import { deleteRoom, renameRoom } from "@/lib/chat/rooms-db";
import { loadChatRecord, replaceChatSession } from "@/lib/chat/session-db";
import { parseSession, serializeSession } from "@/lib/chat/storage";
import { normalizeTitle } from "@/lib/chat/title";
import { isConnectionId, jsonResult, readJsonBody } from "@/lib/inspector/request-body";
import { currentUser } from "@/lib/auth/user";
import { createUserSupabase } from "@/lib/supabase/server";

const MAX_BODY = 5_500_000;

type RoomRouteProps = {
  params: Promise<{ id: string }>;
};

export async function GET(_request: Request, { params }: RoomRouteProps) {
  await connection();
  const user = await currentUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isConnectionId(id)) return jsonResult({ ok: false, error: "대화를 찾지 못했습니다." }, 404);

  try {
    const record = await loadChatRecord(await createUserSupabase(), id);
    const session = record === null ? null : parseSession(record);
    if (!session) return jsonResult({ ok: false, error: "대화를 찾지 못했습니다." }, 404);
    return jsonResult({ session: serializeSession(session) });
  } catch (error) {
    return storageError(error);
  }
}

export async function PUT(request: Request, { params }: RoomRouteProps) {
  await connection();
  const user = await currentUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isConnectionId(id)) return jsonResult({ ok: false, error: "대화를 찾지 못했습니다." }, 404);

  const body = await readJsonBody(request, MAX_BODY);
  if (!body.ok) return jsonResult({ ok: false, error: body.error }, body.status);
  const session = parseSession(body.value);
  if (!session || session.id !== id) return jsonResult({ ok: false, error: "대화 형식이 올바르지 않습니다." }, 400);

  try {
    const supabase = await createUserSupabase();
    const existing = await loadChatRecord(supabase, id);
    if (!existing) return jsonResult({ ok: false, error: "대화를 찾지 못했습니다." }, 404);
    await replaceChatSession(supabase, serializeSession(session));
    return jsonResult({ ok: true });
  } catch (error) {
    return roomWriteError(error);
  }
}

export async function PATCH(request: Request, { params }: RoomRouteProps) {
  await connection();
  const user = await currentUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isConnectionId(id)) return jsonResult({ ok: false, error: "대화를 찾지 못했습니다." }, 404);

  const body = await readJsonBody(request);
  if (!body.ok) return jsonResult({ ok: false, error: body.error }, body.status);
  const title = isRecord(body.value) ? normalizeTitle(body.value.title) : null;
  if (!title) return jsonResult({ ok: false, error: "방 이름을 1자에서 80자 사이로 입력해 주세요." }, 400);

  try {
    const room = await renameRoom(await createUserSupabase(), id, title);
    if (!room) return jsonResult({ ok: false, error: "대화를 찾지 못했습니다." }, 404);
    return jsonResult({ room });
  } catch (error) {
    return storageError(error);
  }
}

export async function DELETE(_request: Request, { params }: RoomRouteProps) {
  await connection();
  const user = await currentUser();
  if (!user) return unauthorized();
  const { id } = await params;
  if (!isConnectionId(id)) return jsonResult({ ok: false, error: "대화를 찾지 못했습니다." }, 404);

  try {
    const removed = await deleteRoom(await createUserSupabase(), id);
    if (!removed) return jsonResult({ ok: false, error: "대화를 찾지 못했습니다." }, 404);
    return jsonResult({ ok: true });
  } catch (error) {
    return storageError(error);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

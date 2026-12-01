import { jsonResult } from "@/lib/inspector/request-body";
import { RoomLimitError } from "@/lib/chat/rooms-db";
import { SupabaseConfigError } from "@/lib/supabase/server";

export function unauthorized(): Response {
  return jsonResult({ ok: false, error: "로그인이 필요합니다." }, 401);
}

export function storageError(error: unknown): Response {
  if (error instanceof SupabaseConfigError) {
    return jsonResult({ ok: false, error: "Supabase 설정이 없습니다." }, 500);
  }
  console.error(error instanceof Error ? error.message : "chat storage failed");
  return jsonResult({ ok: false, error: "대화를 저장소에서 처리하지 못했습니다." }, 502);
}

export function roomWriteError(error: unknown): Response {
  const message = errorText(error);
  if (error instanceof RoomLimitError || message.includes("too many rooms")) {
    return jsonResult({ ok: false, error: "채팅방은 40개까지 만들 수 있습니다." }, 409);
  }
  if (message.includes("room not found")) {
    return jsonResult({ ok: false, error: "대화를 찾지 못했습니다." }, 404);
  }
  return storageError(error);
}

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error) {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string") return message;
  }
  return "";
}

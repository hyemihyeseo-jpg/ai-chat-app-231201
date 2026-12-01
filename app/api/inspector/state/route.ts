import { connection } from "next/server";
import { parseInspectorState, serializeInspectorState } from "@/lib/inspector/storage";
import { loadInspectorRecord, replaceInspectorState } from "@/lib/inspector/state-db";
import { jsonResult, readJsonBody } from "@/lib/inspector/request-body";
import { SupabaseConfigError } from "@/lib/supabase/server";

const MAX_BODY = 2_000_000;

export async function GET() {
  await connection();
  try {
    const record = await loadInspectorRecord();
    const state = record === null ? null : parseInspectorState(record);
    return jsonResult({ state: state ? serializeInspectorState(state) : null });
  } catch (error) {
    return storageError(error);
  }
}

export async function PUT(request: Request) {
  await connection();
  const body = await readJsonBody(request, MAX_BODY);
  if (!body.ok) return jsonResult({ ok: false, error: body.error }, body.status);

  const state = parseInspectorState(body.value);
  if (!state) return jsonResult({ ok: false, error: "서버 설정 형식이 올바르지 않습니다." }, 400);

  try {
    await replaceInspectorState(serializeInspectorState(state));
    return jsonResult({ ok: true });
  } catch (error) {
    return storageError(error);
  }
}

function storageError(error: unknown): Response {
  if (error instanceof SupabaseConfigError) {
    return jsonResult({ ok: false, error: "Supabase 설정이 없습니다." }, 500);
  }
  console.error(error instanceof Error ? error.message : "inspector storage failed");
  return jsonResult({ ok: false, error: "서버 설정을 저장소에서 처리하지 못했습니다." }, 502);
}

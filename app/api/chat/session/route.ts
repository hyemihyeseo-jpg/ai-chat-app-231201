import { connection } from "next/server";
import { unauthorized } from "@/lib/chat/api-response";
import { jsonResult } from "@/lib/inspector/request-body";
import { currentUser } from "@/lib/auth/user";

export async function GET() {
  return retired();
}

export async function PUT() {
  return retired();
}

async function retired() {
  await connection();
  const user = await currentUser();
  if (!user) return unauthorized();
  return jsonResult({ ok: false, error: "대화를 채팅방 주소로 열어 주세요." }, 404);
}

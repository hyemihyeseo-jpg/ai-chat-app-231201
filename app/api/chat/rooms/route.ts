import { connection } from "next/server";
import { roomWriteError, storageError, unauthorized } from "@/lib/chat/api-response";
import { createRoom, listRooms, RoomLimitError } from "@/lib/chat/rooms-db";
import { jsonResult } from "@/lib/inspector/request-body";
import { currentUser } from "@/lib/auth/user";
import { createUserSupabase } from "@/lib/supabase/server";

export async function GET() {
  await connection();
  const user = await currentUser();
  if (!user) return unauthorized();
  try {
    const rooms = await listRooms(await createUserSupabase());
    return jsonResult({ rooms });
  } catch (error) {
    return storageError(error);
  }
}

export async function POST() {
  await connection();
  const user = await currentUser();
  if (!user) return unauthorized();
  try {
    const room = await createRoom(await createUserSupabase(), user.id);
    return jsonResult({ room }, 201);
  } catch (error) {
    if (error instanceof RoomLimitError) return roomWriteError(error);
    return storageError(error);
  }
}

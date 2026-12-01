import type { SupabaseClient } from "@supabase/supabase-js";
import { DEFAULT_ROOM_TITLE } from "@/lib/chat/title";

export const ROOM_LIMIT = 40;

export type RoomRecord = {
  id: string;
  title: string;
  updatedAt: string;
};

type RoomRow = { id: string; title: string; updated_at: string };

export async function listRooms(supabase: SupabaseClient): Promise<RoomRecord[]> {
  const { data, error } = await supabase
    .from("chat_sessions")
    .select("id, title, updated_at")
    .order("updated_at", { ascending: false })
    .limit(ROOM_LIMIT);
  if (error) throw error;
  return ((data ?? []) as RoomRow[]).map(toRoom);
}

export async function createRoom(supabase: SupabaseClient, userId: string): Promise<RoomRecord> {
  const { count, error: countError } = await supabase
    .from("chat_sessions")
    .select("id", { count: "exact", head: true });
  if (countError) throw countError;
  if ((count ?? 0) >= ROOM_LIMIT) {
    throw new RoomLimitError();
  }

  const room = {
    id: crypto.randomUUID(),
    user_id: userId,
    title: DEFAULT_ROOM_TITLE,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase.from("chat_sessions").insert(room);
  if (error) throw error;
  return { id: room.id, title: room.title, updatedAt: room.updated_at };
}

export async function renameRoom(supabase: SupabaseClient, roomId: string, title: string): Promise<RoomRecord | null> {
  const updatedAt = new Date().toISOString();
  const { data, error } = await supabase
    .from("chat_sessions")
    .update({ title, updated_at: updatedAt })
    .eq("id", roomId)
    .select("id, title, updated_at")
    .maybeSingle();
  if (error) throw error;
  return data ? toRoom(data as RoomRow) : null;
}

export async function deleteRoom(supabase: SupabaseClient, roomId: string): Promise<boolean> {
  const { data, error } = await supabase.from("chat_sessions").delete().eq("id", roomId).select("id");
  if (error) throw error;
  return (data ?? []).length > 0;
}

export class RoomLimitError extends Error {
  constructor() {
    super("ROOM_LIMIT");
    this.name = "RoomLimitError";
  }
}

function toRoom(row: RoomRow): RoomRecord {
  return { id: row.id, title: row.title, updatedAt: row.updated_at };
}

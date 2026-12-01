import type { SupabaseClient } from "@supabase/supabase-js";

type SessionRow = { id: string; updated_at: string; title: string };
type MessageRow = {
  id: string;
  position: number;
  role: string;
  content: string;
  created_at: string;
  status: string;
  error_code: string | null;
  error_message: string | null;
};
type ImageRow = { message_id: string; position: number; mime_type: string; src: string };

export async function loadChatRecord(supabase: SupabaseClient, roomId: string): Promise<unknown | null> {
  const sessions = await supabase.from("chat_sessions").select("id, updated_at, title").eq("id", roomId).maybeSingle();
  if (sessions.error) throw sessions.error;
  const session = sessions.data as SessionRow | null;
  if (!session) return null;

  const messages = await supabase
    .from("chat_messages")
    .select("id, position, role, content, created_at, status, error_code, error_message")
    .eq("session_id", session.id)
    .order("position", { ascending: true });
  if (messages.error) throw messages.error;
  const rows = (messages.data ?? []) as MessageRow[];
  const imagesByMessage = await loadImages(supabase, rows);

  return {
    id: session.id,
    title: session.title,
    updatedAt: session.updated_at,
    messages: rows.map((row) => {
      const storedImages = imagesByMessage.get(row.id);
      return {
        id: row.id,
        role: row.role,
        content: row.content,
        createdAt: row.created_at,
        status: row.status,
        ...(row.error_code && row.error_message ? { error: { code: row.error_code, message: row.error_message } } : {}),
        ...(storedImages && storedImages.length > 0 ? { images: storedImages } : {}),
      };
    }),
  };
}

async function loadImages(supabase: SupabaseClient, rows: MessageRow[]) {
  const imagesByMessage = new Map<string, { mimeType: string; src: string }[]>();
  if (rows.length === 0) return imagesByMessage;
  const images = await supabase
    .from("chat_message_images")
    .select("message_id, position, mime_type, src")
    .in(
      "message_id",
      rows.map((row) => row.id),
    )
    .order("position", { ascending: true });
  if (images.error) throw images.error;
  for (const image of (images.data ?? []) as ImageRow[]) {
    const list = imagesByMessage.get(image.message_id) ?? [];
    list.push({ mimeType: image.mime_type, src: image.src });
    imagesByMessage.set(image.message_id, list);
  }
  return imagesByMessage;
}

export async function replaceChatSession(supabase: SupabaseClient, payload: unknown): Promise<void> {
  const { error } = await supabase.rpc("replace_chat_session", { payload });
  if (error) throw error;
}

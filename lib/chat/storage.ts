import { CHAT_LIMITS, type ChatImage, type ChatMessage, type ChatSession } from "@/lib/chat/types";
import { DEFAULT_ROOM_TITLE, normalizeTitle } from "@/lib/chat/title";
import type { RoomRecord } from "@/lib/chat/rooms-db";
import { isStoredMessage, reviveMessage } from "@/lib/chat/turns";
import { isRenderableImage } from "@/lib/inspector/result-view";
import { readJson, writeJson } from "@/lib/storage/remote";

export const SESSION_STORAGE_KEY = "ai-chat-app:session";

const STORAGE_BUDGET = 4_500_000;

export async function loadRoom(roomId: string): Promise<{ session: ChatSession | null; failed: boolean }> {
  const remote = await readJson(`/api/chat/rooms/${roomId}`);
  if (!remote.ok) return { session: null, failed: true };
  const record = isRecord(remote.value) ? remote.value.session : null;
  return { session: record == null ? null : parseSession(record), failed: false };
}

export async function saveRoom(session: ChatSession, keepalive = false): Promise<boolean> {
  return writeJson(`/api/chat/rooms/${session.id}`, serializeSession(session), keepalive);
}

export async function listRooms(): Promise<{ ok: true; rooms: RoomRecord[] } | { ok: false }> {
  const remote = await readJson("/api/chat/rooms");
  if (!remote.ok || !isRecord(remote.value) || !Array.isArray(remote.value.rooms)) return { ok: false };
  const rooms = remote.value.rooms.map(parseRoom).filter((room): room is RoomRecord => room !== null);
  return { ok: true, rooms };
}

export async function createRoom(): Promise<{ ok: true; room: RoomRecord } | { ok: false; error: string }> {
  const remote = await sendJson("/api/chat/rooms", "POST");
  if (!remote.ok || !isRecord(remote.value)) {
    return { ok: false, error: readError(remote.value) };
  }
  const room = parseRoom(remote.value.room);
  if (!room) return { ok: false, error: "새 대화를 만들지 못했습니다." };
  return { ok: true, room };
}

export async function renameRoom(roomId: string, title: string): Promise<RoomRecord | null> {
  const remote = await sendJson(`/api/chat/rooms/${roomId}`, "PATCH", { title });
  if (!remote.ok || !isRecord(remote.value)) return null;
  return parseRoom(remote.value.room);
}

export async function deleteRoom(roomId: string): Promise<boolean> {
  const remote = await sendJson(`/api/chat/rooms/${roomId}`, "DELETE");
  return remote.ok;
}

export function clearLegacySession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Shared browsers should not keep the old anonymous copy.
  }
}

export function parseSession(value: unknown): ChatSession | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || value.id.length === 0 || value.id.length > 80) return null;
  if (typeof value.updatedAt !== "string" || !Array.isArray(value.messages)) return null;

  const messages = value.messages
    .filter(isStoredMessage)
    .slice(-CHAT_LIMITS.maxStoredMessages)
    .map((message) => {
      const revived = reviveMessage(message);
      const images = readStoredImages((message as { images?: unknown }).images);
      return images.length > 0 ? { ...revived, images } : revived;
    });
  return { id: value.id, title: normalizeTitle(value.title) ?? DEFAULT_ROOM_TITLE, updatedAt: value.updatedAt, messages };
}

export function serializeSession(session: ChatSession): ChatSession {
  const messages = session.messages.slice(-CHAT_LIMITS.maxStoredMessages).map(storedMessage);
  return {
    id: session.id,
    title: normalizeTitle(session.title) ?? DEFAULT_ROOM_TITLE,
    updatedAt: session.updatedAt,
    messages: fitImages(messages),
  };
}

function parseRoom(value: unknown): RoomRecord | null {
  if (!isRecord(value)) return null;
  if (typeof value.id !== "string" || typeof value.updatedAt !== "string") return null;
  const title = normalizeTitle(value.title);
  if (!title) return null;
  return { id: value.id, title, updatedAt: value.updatedAt };
}

function readError(value: unknown): string {
  if (isRecord(value) && typeof value.error === "string" && value.error.length > 0) return value.error;
  return "새 대화를 만들지 못했습니다.";
}

async function sendJson(
  url: string,
  method: "POST" | "PATCH" | "DELETE",
  body?: unknown,
): Promise<{ ok: boolean; value: unknown }> {
  try {
    const response = await fetch(url, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
    });
    const value = await response.json().catch(() => null);
    return { ok: response.ok, value };
  } catch {
    return { ok: false, value: null };
  }
}

function storedMessage(message: ChatMessage): ChatMessage {
  const images = message.images?.filter(isStoredImage);
  return {
    id: message.id,
    role: message.role,
    content: message.content,
    createdAt: message.createdAt,
    status: message.status,
    ...(message.error ? { error: { code: message.error.code, message: message.error.message } } : {}),
    ...(images && images.length > 0 ? { images } : {}),
  };
}

function fitImages(messages: ChatMessage[]): ChatMessage[] {
  const fitted = messages.map((message) => ({ ...message, images: message.images ? [...message.images] : undefined }));
  const sessionSize = () => JSON.stringify(fitted).length;
  if (sessionSize() <= STORAGE_BUDGET) return fitted;
  for (const message of fitted) {
    if (!message.images?.length) continue;
    message.images = undefined;
    if (sessionSize() <= STORAGE_BUDGET) break;
  }
  return fitted;
}

function readStoredImages(value: unknown): ChatImage[] {
  if (!Array.isArray(value)) return [];
  const images: ChatImage[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const mimeType = (item as { mimeType?: unknown }).mimeType;
    const src = (item as { src?: unknown }).src;
    if (typeof mimeType !== "string" || typeof src !== "string" || src.length > 1_500_000) continue;
    const image = { mimeType, src };
    if (isRenderableImage(image)) images.push(image);
    if (images.length >= 4) break;
  }
  return images;
}

function isStoredImage(image: ChatImage): boolean {
  return image.src.length <= 1_500_000 && isRenderableImage(image);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

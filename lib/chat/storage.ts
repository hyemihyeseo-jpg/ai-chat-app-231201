import { CHAT_LIMITS, type ChatImage, type ChatMessage, type ChatSession } from "@/lib/chat/types";
import { isStoredMessage, reviveMessage } from "@/lib/chat/turns";
import { isRenderableImage } from "@/lib/inspector/result-view";
import { readJson, writeJson } from "@/lib/storage/remote";

export const SESSION_STORAGE_KEY = "ai-chat-app:session";

const STORAGE_BUDGET = 4_500_000;
const SESSION_URL = "/api/chat/session";

export async function loadSession(): Promise<{ session: ChatSession | null; failed: boolean }> {
  const local = readLocalSession();
  const remote = await readJson(SESSION_URL);
  if (!remote.ok) return { session: local, failed: true };

  const record = isRecord(remote.value) ? remote.value.session : null;
  const remoteSession = record == null ? null : parseSession(record);
  if (hasMessages(remoteSession)) {
    clearLocalSession();
    return { session: remoteSession, failed: false };
  }
  if (hasMessages(local)) {
    const saved = await saveSession(local);
    if (saved) clearLocalSession();
    return { session: local, failed: !saved };
  }

  clearLocalSession();
  return { session: remoteSession, failed: false };
}

export async function saveSession(session: ChatSession, keepalive = false): Promise<boolean> {
  return writeJson(SESSION_URL, serializeSession(session), keepalive);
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
  return { id: value.id, updatedAt: value.updatedAt, messages };
}

export function serializeSession(session: ChatSession): { id: string; updatedAt: string; messages: ChatMessage[] } {
  const messages = session.messages.slice(-CHAT_LIMITS.maxStoredMessages).map(storedMessage);
  return { id: session.id, updatedAt: session.updatedAt, messages: fitImages(messages) };
}

function hasMessages(session: ChatSession | null): session is ChatSession {
  return session !== null && session.messages.length > 0;
}

function readLocalSession(): ChatSession | null {
  try {
    const raw = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return parseSession(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function clearLocalSession(): void {
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // The browser copy is only a migration source.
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

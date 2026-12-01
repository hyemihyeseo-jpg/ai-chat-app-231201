import { chatError, isChatError } from "@/lib/chat/errors";
import { DEFAULT_ROOM_TITLE } from "@/lib/chat/title";
import {
  CHAT_LIMITS,
  type ChatError,
  type ChatMessage,
  type ChatRole,
  type ChatSession,
  type ChatTurn,
  type MessageStatus,
} from "@/lib/chat/types";

export function createEmptySession(): ChatSession {
  return {
    id: crypto.randomUUID(),
    title: DEFAULT_ROOM_TITLE,
    updatedAt: new Date().toISOString(),
    messages: [],
  };
}

export function createMessage(role: ChatRole, content: string, status: MessageStatus): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role,
    content,
    createdAt: new Date().toISOString(),
    status,
  };
}

export function coalesceTurns(turns: ChatTurn[]): ChatTurn[] {
  const merged: ChatTurn[] = [];

  for (const turn of turns) {
    const previous = merged.at(-1);
    if (previous && previous.role === turn.role) {
      previous.content = `${previous.content}\n\n${turn.content}`;
      continue;
    }
    merged.push({ role: turn.role, content: turn.content });
  }

  while (merged[0]?.role === "assistant") merged.shift();
  return merged;
}

export function selectTurns(messages: ChatMessage[]): ChatTurn[] {
  const turns: ChatTurn[] = [];

  for (const message of messages) {
    const content = message.content.trim();
    if (!content || content.length > CHAT_LIMITS.maxTurnChars) continue;
    turns.push({ role: message.role, content });
  }

  const merged = coalesceTurns(turns).slice(-CHAT_LIMITS.maxTurns);
  let total = merged.reduce((sum, turn) => sum + turn.content.length, 0);
  let start = 0;

  while (start < merged.length - 1 && total > CHAT_LIMITS.maxTotalChars) {
    total -= merged[start].content.length;
    start += 1;
  }

  const fitted = merged.slice(start);
  while (fitted[0]?.role === "assistant") fitted.shift();
  if (fitted.at(-1)?.role !== "user") return [];
  return fitted;
}

export type ChatRequestResult = { ok: true; turns: ChatTurn[] } | { ok: false; error: ChatError };

export function parseChatRequest(body: unknown): ChatRequestResult {
  if (typeof body !== "object" || body === null || Array.isArray(body) || !("messages" in body)) {
    return { ok: false, error: chatError("INVALID_REQUEST") };
  }

  const messages = (body as { messages?: unknown }).messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > CHAT_LIMITS.maxTurns) {
    return { ok: false, error: chatError("INVALID_REQUEST") };
  }

  const turns: ChatTurn[] = [];
  let total = 0;

  for (const item of messages) {
    if (typeof item !== "object" || item === null || Array.isArray(item)) {
      return { ok: false, error: chatError("INVALID_REQUEST") };
    }

    const role = (item as { role?: unknown }).role;
    const content = (item as { content?: unknown }).content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") {
      return { ok: false, error: chatError("INVALID_REQUEST") };
    }

    const trimmed = content.trim();
    if (!trimmed || trimmed.length > CHAT_LIMITS.maxTurnChars) {
      return { ok: false, error: chatError("INVALID_REQUEST") };
    }

    total += trimmed.length;
    if (total > CHAT_LIMITS.maxTotalChars) {
      return { ok: false, error: chatError("INVALID_REQUEST") };
    }

    turns.push({ role, content: trimmed });
  }

  const normalized = coalesceTurns(turns);
  if (normalized.length === 0 || normalized[0]?.role !== "user" || normalized.at(-1)?.role !== "user") {
    return { ok: false, error: chatError("INVALID_REQUEST") };
  }

  return { ok: true, turns: normalized };
}

export function trimMessages(messages: ChatMessage[]): ChatMessage[] {
  if (messages.length <= CHAT_LIMITS.maxStoredMessages) return messages;
  return messages.slice(-CHAT_LIMITS.maxStoredMessages);
}

export function reviveMessage(message: ChatMessage): ChatMessage {
  if (message.status !== "streaming") return message;
  if (message.content.trim()) {
    return { ...message, status: "cancelled", error: undefined };
  }
  return {
    ...message,
    status: "error",
    error: chatError("UPSTREAM", "응답이 끝나기 전에 중단되었습니다. 다시 시도해 주세요."),
  };
}

export function isStoredMessage(value: unknown): value is ChatMessage {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const message = value as Partial<ChatMessage>;
  const statusOk =
    message.status === "streaming" ||
    message.status === "complete" ||
    message.status === "error" ||
    message.status === "cancelled";

  return (
    typeof message.id === "string" &&
    message.id.length > 0 &&
    message.id.length <= 80 &&
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string" &&
    message.content.length <= 200_000 &&
    typeof message.createdAt === "string" &&
    statusOk &&
    (message.error === undefined || isChatError(message.error))
  );
}

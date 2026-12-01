import type { ChatMessage } from "@/lib/chat/types";

export const DEFAULT_ROOM_TITLE = "새 대화";

const AUTO_TITLE_MAX = 40;

export function normalizeTitle(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const title = value.replace(/\s+/g, " ").trim();
  if (title.length < 1 || title.length > 80) return null;
  return title;
}

export function titleFromMessages(messages: ChatMessage[], current: string): string {
  if (current !== DEFAULT_ROOM_TITLE) return current;
  const first = messages.find((message) => message.role === "user" && message.content.trim());
  if (!first) return DEFAULT_ROOM_TITLE;
  const text = first.content.replace(/\s+/g, " ").trim();
  if (text.length <= AUTO_TITLE_MAX) return text;
  return `${text.slice(0, AUTO_TITLE_MAX - 1)}…`;
}

import { isChatError } from "@/lib/chat/errors";
import type { ChatStreamEvent } from "@/lib/chat/types";
import { isRenderableImage } from "@/lib/inspector/result-view";

const encoder = new TextEncoder();

export function encodeSseEvent(event: ChatStreamEvent): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(event)}\n\n`);
}

export function parseStreamEvent(value: unknown): ChatStreamEvent | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const record = value as {
    type?: unknown;
    text?: unknown;
    code?: unknown;
    message?: unknown;
    mimeType?: unknown;
    src?: unknown;
  };

  if (record.type === "delta" && typeof record.text === "string") {
    return { type: "delta", text: record.text };
  }
  if (record.type === "status" && typeof record.text === "string" && record.text.length <= 200) {
    return { type: "status", text: record.text };
  }
  if (record.type === "image" && typeof record.mimeType === "string" && typeof record.src === "string") {
    const image = { mimeType: record.mimeType, src: record.src };
    if (isRenderableImage(image) && image.src.length <= 1_500_000) return { type: "image", ...image };
  }
  if (record.type === "done") return { type: "done" };

  if (record.type === "error") {
    const error = { code: record.code, message: record.message };
    if (isChatError(error)) return { type: "error", code: error.code, message: error.message };
  }
  return null;
}

export function parseSseBlock(block: string): ChatStreamEvent | null {
  const data = block
    .split("\n")
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trimStart())
    .join("\n")
    .trim();

  if (!data) return null;

  try {
    return parseStreamEvent(JSON.parse(data) as unknown);
  } catch {
    return null;
  }
}

import { chatError, isAbortError, isChatError, mapHttpStatus } from "@/lib/chat/errors";
import { parseSseBlock } from "@/lib/chat/events";
import type { ChatError, ChatImage, ChatTurn } from "@/lib/chat/types";

export type StreamChatResult =
  | { status: "done" }
  | { status: "aborted" }
  | { status: "error"; error: ChatError };

type StreamChatInput = {
  turns: ChatTurn[];
  signal: AbortSignal;
  onDelta: (text: string) => void;
  onImage: (image: ChatImage) => void;
  onStatus: (text: string) => void;
};

export async function streamChat(input: StreamChatInput): Promise<StreamChatResult> {
  let response: Response;
  try {
    response = await fetch("/api/chat/stream", {
      method: "POST",
      headers: {
        Accept: "text/event-stream",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messages: input.turns }),
      signal: input.signal,
    });
  } catch (error) {
    if (input.signal.aborted || isAbortError(error)) return { status: "aborted" };
    return { status: "error", error: chatError("NETWORK") };
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (!response.ok || !contentType.includes("text/event-stream")) {
    return { status: "error", error: await readErrorResponse(response) };
  }

  const reader = response.body?.getReader();
  if (!reader) return { status: "error", error: chatError("UPSTREAM") };

  const decoder = new TextDecoder();
  let buffer = "";
  let sawDone = false;

  try {
    while (!input.signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split("\n\n");
      buffer = blocks.pop() ?? "";

      for (const block of blocks) {
        if (!block.trim()) continue;
        const event = parseSseBlock(block);
        if (!event) return { status: "error", error: chatError("UPSTREAM") };

        if (event.type === "delta") {
          if (event.text) input.onDelta(event.text);
          continue;
        }

        if (event.type === "image") {
          input.onImage({ mimeType: event.mimeType, src: event.src });
          continue;
        }

        if (event.type === "status") {
          input.onStatus(event.text);
          continue;
        }

        if (event.type === "error") {
          await reader.cancel().catch(() => undefined);
          return { status: "error", error: { code: event.code, message: event.message } };
        }

        sawDone = true;
      }

      if (sawDone) break;
    }
  } catch (error) {
    if (input.signal.aborted || isAbortError(error)) return { status: "aborted" };
    return { status: "error", error: chatError("NETWORK") };
  } finally {
    reader.releaseLock();
  }

  if (input.signal.aborted) return { status: "aborted" };
  if (!sawDone) return { status: "error", error: chatError("UPSTREAM") };
  return { status: "done" };
}

async function readErrorResponse(response: Response): Promise<ChatError> {
  try {
    const body: unknown = await response.json();
    if (isChatError(body)) return body;
  } catch {
    return mapHttpStatus(response.status);
  }
  return mapHttpStatus(response.status);
}

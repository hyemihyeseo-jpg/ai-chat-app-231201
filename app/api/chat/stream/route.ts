import { chatError, isAbortError, MappedChatError, mapHttpStatus } from "@/lib/chat/errors";
import { encodeSseEvent } from "@/lib/chat/events";
import { CHAT_LIMITS, type ChatError, type ChatStreamEvent } from "@/lib/chat/types";
import { parseChatRequest } from "@/lib/chat/turns";
import { streamGeminiChat } from "@/lib/gemini/stream-chat";
import { currentUser } from "@/lib/auth/user";

const TIMEOUT_MS = 120_000;
const TIMEOUT_MESSAGE = "응답 시간이 너무 길어 중단했습니다. 다시 시도해 주세요.";

export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return jsonError(chatError("UNAUTHORIZED", "로그인한 뒤에 대화를 보낼 수 있습니다."), 401);

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return jsonError(chatError("INVALID_REQUEST"), 400);
  }

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > CHAT_LIMITS.maxBodyBytes) {
    return jsonError(chatError("INVALID_REQUEST"), 413);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(chatError("INVALID_REQUEST"), 400);
  }

  const parsed = parseChatRequest(body);
  if (!parsed.ok) return jsonError(parsed.error, 400);

  const timeoutSignal = AbortSignal.timeout(TIMEOUT_MS);
  const signal = AbortSignal.any([request.signal, timeoutSignal]);
  const turns = parsed.turns;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;

      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {
          closed = true;
        }
      };

      const send = (event: ChatStreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encodeSseEvent(event));
        } catch {
          closed = true;
        }
      };

      try {
        for await (const event of streamGeminiChat(turns, signal)) {
          if (signal.aborted) break;
          if (event.type === "delta") send({ type: "delta", text: event.text });
          else if (event.type === "image") send({ type: "image", mimeType: event.image.mimeType, src: event.image.src });
          else send({ type: "status", text: event.text });
        }

        if (request.signal.aborted) return;
        if (timeoutSignal.aborted) {
          send({ type: "error", ...chatError("UPSTREAM", TIMEOUT_MESSAGE) });
          return;
        }

        send({ type: "done" });
      } catch (error) {
        if (request.signal.aborted || (isAbortError(error) && !timeoutSignal.aborted)) return;
        if (timeoutSignal.aborted) {
          send({ type: "error", ...chatError("UPSTREAM", TIMEOUT_MESSAGE) });
          return;
        }

        const mapped = toChatError(error);
        const name = error instanceof Error ? error.name : "unknown";
        console.error(`[chat] stream failed code=${mapped.code} status=${readStatus(error) ?? "none"} name=${name}`);
        send({ type: "error", code: mapped.code, message: mapped.message });
      } finally {
        close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "Content-Type": "text/event-stream; charset=utf-8",
      "X-Accel-Buffering": "no",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function jsonError(error: ChatError, status: number) {
  return Response.json(error, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function toChatError(error: unknown): ChatError {
  if (error instanceof MappedChatError) return error.chatError;
  return mapHttpStatus(readStatus(error));
}

function readStatus(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === "number") return status;
  }
  return undefined;
}

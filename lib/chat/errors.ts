import { CHAT_ERROR_CODES, type ChatError, type ChatErrorCode } from "@/lib/chat/types";

const MESSAGES: Record<ChatErrorCode, string> = {
  INVALID_REQUEST: "메시지를 확인해 주세요. 비어 있거나 너무 길면 보낼 수 없습니다.",
  UNAUTHORIZED: "API 키 인증에 실패했습니다. 서버 설정을 확인해 주세요.",
  FORBIDDEN: "이 모델이나 API를 사용할 권한이 없습니다.",
  RATE_LIMIT: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
  UPSTREAM: "응답을 만들지 못했습니다. 다시 시도해 주세요.",
  CONFIG: "서버에 Gemini 설정이 없습니다. 환경 변수를 확인해 주세요.",
  NETWORK: "네트워크 연결을 확인한 뒤 다시 시도해 주세요.",
};

export function chatError(code: ChatErrorCode, message = MESSAGES[code]): ChatError {
  return { code, message };
}

export function mapHttpStatus(status: number | undefined): ChatError {
  switch (status) {
    case 400:
      return chatError("INVALID_REQUEST");
    case 401:
      return chatError("UNAUTHORIZED");
    case 403:
      return chatError("FORBIDDEN");
    case 404:
      return chatError("UPSTREAM", "설정한 Gemini 모델을 찾을 수 없습니다.");
    case 429:
      return chatError("RATE_LIMIT");
    case 503:
      return chatError("UPSTREAM", "선택한 모델의 수요가 많아 잠시 응답할 수 없습니다. 잠시 후 다시 시도해 주세요.");
    default:
      if (status !== undefined && status >= 500) return chatError("UPSTREAM");
      return chatError("UPSTREAM");
  }
}

export function isChatError(value: unknown): value is ChatError {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const record = value as { code?: unknown; message?: unknown };
  return (
    typeof record.code === "string" &&
    (CHAT_ERROR_CODES as readonly string[]).includes(record.code) &&
    typeof record.message === "string" &&
    record.message.length > 0 &&
    record.message.length <= 400
  );
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
}

export class MappedChatError extends Error {
  readonly chatError: ChatError;

  constructor(error: ChatError) {
    super(error.code);
    this.name = "MappedChatError";
    this.chatError = error;
  }
}

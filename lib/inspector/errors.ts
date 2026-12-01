import { SdkError, SdkErrorCode, SdkHttpError } from "@modelcontextprotocol/client";

export class InspectorError extends Error {
  readonly status: number;
  readonly disconnect: boolean;

  constructor(message: string, status: number, disconnect = false) {
    super(message);
    this.name = "InspectorError";
    this.status = status;
    this.disconnect = disconnect;
  }
}

const DETAIL_LIMIT = 400;

export function describeMcpError(error: unknown, stderrTail = ""): string {
  const status = httpStatus(error);
  if (status === 401) return "인증이 거부되었습니다. 헤더를 확인해 주세요.";
  if (status === 403) return "서버가 요청을 거부했습니다.";
  if (status === 404) return "엔드포인트를 찾을 수 없습니다.";
  if (status === 429) return "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.";
  if (status !== undefined && status >= 500) return "MCP 서버가 오류를 반환했습니다.";

  const stderr = clean(stderrTail);
  const code = nodeCode(error);
  if (code === "ENOENT" || commandMissing(stderr)) {
    return "명령을 찾을 수 없습니다. PATH에 있는 실행 파일인지 확인해 주세요.";
  }
  if (code === "EACCES") return "명령을 실행할 권한이 없습니다.";
  if (hasCode(error, SdkErrorCode.RequestTimeout)) return "응답 시간이 초과되었습니다.";
  if (hasCode(error, SdkErrorCode.ConnectionClosed) || hasCode(error, SdkErrorCode.NotConnected)) {
    return stderr || "MCP 연결이 끊어졌습니다.";
  }

  const detail = clean(error instanceof Error ? error.message : "");
  if (detail && stderr) return `${detail}\n${stderr}`.slice(0, 800);
  if (detail) return detail;
  if (stderr) return stderr;
  return "MCP 서버와 통신하지 못했습니다.";
}

export function isTransportDown(error: unknown): boolean {
  return (
    hasCode(error, SdkErrorCode.ConnectionClosed) ||
    hasCode(error, SdkErrorCode.NotConnected) ||
    nodeCode(error) === "EPIPE" ||
    nodeCode(error) === "ECONNRESET"
  );
}

function hasCode(error: unknown, code: SdkErrorCode): boolean {
  return error instanceof SdkError && error.code === code;
}

function httpStatus(error: unknown): number | undefined {
  if (error instanceof SdkHttpError) return error.status;
  const cause = error instanceof Error ? error.cause : undefined;
  if (cause && cause !== error) return httpStatus(cause);
  return undefined;
}

function nodeCode(error: unknown): string | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current && typeof current === "object"; depth += 1) {
    if ("code" in current && typeof current.code === "string" && current.code.startsWith("E")) return current.code;
    current = "cause" in current ? current.cause : undefined;
  }
  return undefined;
}

function commandMissing(text: string): boolean {
  const lower = text.toLowerCase();
  return (
    lower.includes("enoent") ||
    lower.includes("not recognized") ||
    lower.includes("command not found") ||
    text.includes("내부 또는 외부 명령")
  );
}

function clean(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, DETAIL_LIMIT);
}

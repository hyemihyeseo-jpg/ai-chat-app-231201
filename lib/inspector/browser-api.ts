import { isRenderableImage, type ResultImage } from "@/lib/inspector/result-view";
import type { SessionView } from "@/lib/inspector/sessions";
import type { CallResult, Catalog, ServerInput } from "@/lib/inspector/types";

export type ConnectPayload = {
  connectionId: string;
  remoteName?: string;
  remoteVersion?: string;
  instructions?: string;
} & Catalog;

type Ok<T> = { ok: true; value: T };
type Err = { ok: false; error: string; disconnect?: boolean };

export function requestConnect(input: ServerInput): Promise<Ok<ConnectPayload> | Err> {
  return postJson("/api/inspector/connections", input, (value) => {
    if (!isRecord(value) || value.ok !== true || typeof value.connectionId !== "string") {
      return { ok: false, error: "연결 응답을 해석하지 못했습니다." };
    }
    return {
      ok: true,
      value: {
        connectionId: value.connectionId,
        remoteName: typeof value.remoteName === "string" ? value.remoteName : undefined,
        remoteVersion: typeof value.remoteVersion === "string" ? value.remoteVersion : undefined,
        instructions: typeof value.instructions === "string" ? value.instructions : undefined,
        tools: Array.isArray(value.tools) ? value.tools : [],
        resources: Array.isArray(value.resources) ? value.resources : [],
        prompts: Array.isArray(value.prompts) ? value.prompts : [],
      },
    };
  });
}

export function requestCall(
  connectionId: string,
  body: unknown,
): Promise<Ok<{ failed: boolean; body: string; images: ResultImage[] }> | Err> {
  return postJson(`/api/inspector/connections/${connectionId}`, body, (value) => {
    if (!isRecord(value)) return { ok: false, error: "실행 응답을 해석하지 못했습니다." };
    if (value.ok !== true || typeof value.body !== "string") {
      return {
        ok: false,
        error: typeof value.error === "string" ? value.error : "실행에 실패했습니다.",
        disconnect: value.disconnect === true,
      };
    }
    return { ok: true, value: { failed: value.failed === true, body: value.body, images: readImages(value.images) } };
  });
}

export async function requestSession(
  connectionId: string,
): Promise<{ status: "alive"; view: SessionView } | { status: "missing" } | { status: "unknown" }> {
  let response: Response;
  try {
    response = await fetch(`/api/inspector/connections/${connectionId}`);
  } catch {
    return { status: "unknown" };
  }
  if (response.status === 404) return { status: "missing" };
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { status: "unknown" };
  }
  if (!response.ok || !isRecord(payload) || payload.ok !== true) return { status: "unknown" };
  return { status: "alive", view: readView(payload) };
}

export function releaseConnection(connectionId: string): void {
  void fetch(`/api/inspector/connections/${connectionId}`, { method: "DELETE", keepalive: true }).catch(() => undefined);
}

async function postJson<T>(url: string, body: unknown, read: (value: unknown) => Ok<T> | Err): Promise<Ok<T> | Err> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return { ok: false, error: "네트워크 연결을 확인한 뒤 다시 시도해 주세요." };
  }
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return { ok: false, error: "서버 응답을 해석하지 못했습니다." };
  }
  if (!response.ok) {
    const error = isRecord(payload) && typeof payload.error === "string" ? payload.error : "요청에 실패했습니다.";
    return { ok: false, error, disconnect: isRecord(payload) && payload.disconnect === true };
  }
  return read(payload);
}

function readView(value: Record<string, unknown>): SessionView {
  const catalog = isRecord(value.catalog) ? value.catalog : {};
  return {
    remoteName: typeof value.remoteName === "string" ? value.remoteName : undefined,
    remoteVersion: typeof value.remoteVersion === "string" ? value.remoteVersion : undefined,
    instructions: typeof value.instructions === "string" ? value.instructions : undefined,
    catalog: {
      tools: Array.isArray(catalog.tools) ? catalog.tools : [],
      resources: Array.isArray(catalog.resources) ? catalog.resources : [],
      prompts: Array.isArray(catalog.prompts) ? catalog.prompts : [],
    },
    result: readResult(value.result),
  };
}

function readResult(value: unknown): CallResult | null {
  if (!isRecord(value) || typeof value.body !== "string" || typeof value.title !== "string") return null;
  if (value.kind !== "tool" && value.kind !== "resource" && value.kind !== "prompt") return null;
  return { kind: value.kind, title: value.title, ok: value.ok !== false, body: value.body, images: readImages(value.images) };
}

function readImages(value: unknown): ResultImage[] {
  if (!Array.isArray(value)) return [];
  const images: ResultImage[] = [];
  for (const item of value) {
    if (!isRecord(item) || typeof item.mimeType !== "string" || typeof item.src !== "string") continue;
    const image = { mimeType: item.mimeType, src: item.src };
    if (isRenderableImage(image)) images.push(image);
  }
  return images;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

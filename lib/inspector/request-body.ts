const MAX_BODY = 200_000;

export async function readJsonBody(
  request: Request,
  max = MAX_BODY,
): Promise<{ ok: true; value: unknown } | { ok: false; error: string; status: number }> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) {
    return { ok: false, error: "JSON 요청만 받을 수 있습니다.", status: 415 };
  }
  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > max) {
    return { ok: false, error: "요청이 너무 큽니다.", status: 413 };
  }
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, error: "요청 본문을 읽지 못했습니다.", status: 400 };
  }
  if (text.length > max) return { ok: false, error: "요청이 너무 큽니다.", status: 413 };
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, error: "JSON 형식이 아닙니다.", status: 400 };
  }
}

export function jsonResult(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: { "cache-control": "no-store" } });
}

export function isConnectionId(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
}

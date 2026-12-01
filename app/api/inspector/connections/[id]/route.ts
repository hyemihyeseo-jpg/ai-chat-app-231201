import { parseCall } from "@/lib/inspector/call";
import { InspectorError } from "@/lib/inspector/errors";
import { describeConnection, dropConnection, invokeConnection } from "@/lib/inspector/mcp-client";
import { isConnectionId, jsonResult, readJsonBody } from "@/lib/inspector/request-body";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const id = await connectionId(context);
  if (!id) return jsonResult({ ok: false, error: "연결을 찾을 수 없습니다." }, 404);
  const view = await describeConnection(id);
  if (!view) return jsonResult({ ok: false, error: "연결이 없거나 만료되었습니다." }, 404);
  return jsonResult({ ok: true, ...view });
}

export async function POST(request: Request, context: RouteContext) {
  const id = await connectionId(context);
  if (!id) return jsonResult({ ok: false, error: "연결을 찾을 수 없습니다." }, 404);

  const body = await readJsonBody(request);
  if (!body.ok) return jsonResult({ ok: false, error: body.error }, body.status);
  const call = parseCall(body.value);
  if (!call.ok) return jsonResult({ ok: false, error: call.error }, 400);

  try {
    const result = await invokeConnection(id, call.value);
    return jsonResult({ ok: true, failed: result.failed, body: result.body, images: result.images });
  } catch (error) {
    if (error instanceof InspectorError) {
      return jsonResult({ ok: false, error: error.message, disconnect: error.disconnect }, error.status);
    }
    return jsonResult({ ok: false, error: "MCP 서버와 통신하지 못했습니다." }, 502);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const id = await connectionId(context);
  if (!id) return jsonResult({ ok: false, error: "연결을 찾을 수 없습니다." }, 404);
  await dropConnection(id);
  return jsonResult({ ok: true });
}

async function connectionId(context: RouteContext): Promise<string | null> {
  const { id } = await context.params;
  return isConnectionId(id) ? id : null;
}

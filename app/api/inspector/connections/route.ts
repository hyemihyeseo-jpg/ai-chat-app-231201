import { InspectorError } from "@/lib/inspector/errors";
import { parseConnectionRequest } from "@/lib/inspector/config";
import { openConnection } from "@/lib/inspector/mcp-client";
import { jsonResult, readJsonBody } from "@/lib/inspector/request-body";

export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body.ok) return jsonResult({ ok: false, error: body.error }, body.status);

  const config = parseConnectionRequest(body.value);
  if (!config.ok) return jsonResult({ ok: false, error: config.error }, 400);

  try {
    const opened = await openConnection(config.value);
    return jsonResult({ ok: true, ...opened });
  } catch (error) {
    if (error instanceof InspectorError) return jsonResult({ ok: false, error: error.message }, error.status);
    return jsonResult({ ok: false, error: "MCP 서버와 통신하지 못했습니다." }, 502);
  }
}

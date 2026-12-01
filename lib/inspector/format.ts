import type { ConnectionStatus, McpServer, McpTransport } from "@/lib/inspector/types";

export function statusLabel(status: ConnectionStatus): string {
  if (status === "connecting") return "연결 중";
  if (status === "connected") return "연결됨";
  if (status === "error") return "연결 실패";
  return "연결 안 됨";
}

export function transportLabel(transport: McpTransport): string {
  return transport === "stdio" ? "STDIO" : "Streamable HTTP";
}

export function endpointSummary(server: Pick<McpServer, "transport" | "command" | "args" | "url">): string {
  if (server.transport === "stdio") {
    return [server.command, ...server.args].filter((part) => part.length > 0).join(" ");
  }
  return server.url;
}

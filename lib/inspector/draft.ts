import type { McpServer, ServerDraft } from "@/lib/inspector/types";

export function blankDraft(): ServerDraft {
  return {
    name: "",
    transport: "stdio",
    command: "",
    argsText: "",
    cwd: "",
    envRows: [],
    url: "",
    headerRows: [],
  };
}

export function toDraft(server: McpServer): ServerDraft {
  return {
    id: server.id,
    name: server.name,
    transport: server.transport,
    command: server.command,
    argsText: server.args.join("\n"),
    cwd: server.cwd,
    envRows: server.env.map((pair) => ({ id: crypto.randomUUID(), key: pair.key, value: pair.value })),
    url: server.url,
    headerRows: server.headers.map((pair) => ({ id: crypto.randomUUID(), key: pair.key, value: pair.value })),
  };
}

import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { describeMcpError, InspectorError, isTransportDown } from "@/lib/inspector/errors";
import { closeSession, rememberSession, touchSession, writeSessionView, type SessionKind, type SessionView } from "@/lib/inspector/sessions";
import { presentResult, type ResultImage } from "@/lib/inspector/result-view";
import type { CallResult, Catalog, PromptDef, ResourceDef, ServerInput, ToolDef } from "@/lib/inspector/types";

const CONNECT_TIMEOUT_MS = 20_000;
const CALL_TIMEOUT_MS = 60_000;

export type InspectorCall =
  | { kind: "tool"; name: string; arguments?: Record<string, unknown> }
  | { kind: "resource"; uri: string }
  | { kind: "prompt"; name: string; arguments?: Record<string, string> };

export type OpenedConnection = {
  connectionId: string;
  remoteName?: string;
  remoteVersion?: string;
  instructions?: string;
} & Catalog;

export async function openConnection(input: ServerInput): Promise<OpenedConnection> {
  const client = new Client(
    { name: "ai-chat-inspector", version: "0.1.0" },
    { versionNegotiation: { mode: "auto" } },
  );
  const opened = openTransport(input);
  try {
    await client.connect(opened.transport, { timeout: CONNECT_TIMEOUT_MS });
    const catalog = await readCatalog(client);
    const remote = client.getServerVersion();
    const connectionId = await rememberSession({ client, transport: opened.transport, kind: opened.kind });
    const view: SessionView = {
      remoteName: remote?.name,
      remoteVersion: remote?.version,
      instructions: clip(client.getInstructions(), 2_000),
      catalog,
      result: null,
    };
    writeSessionView(connectionId, view);
    return {
      connectionId,
      remoteName: remote?.name,
      remoteVersion: remote?.version,
      instructions: clip(client.getInstructions(), 2_000),
      ...catalog,
    };
  } catch (error) {
    await new Promise((resolve) => setTimeout(resolve, 50));
    await client.close().catch(() => undefined);
    throw new InspectorError(describeMcpError(error, opened.stderrTail()), 502);
  }
}

export async function invokeConnection(
  id: string,
  call: InspectorCall,
): Promise<{ failed: boolean; body: string; images: ResultImage[] }> {
  const session = touchSession(id);
  if (!session) throw new InspectorError("연결이 없거나 만료되었습니다. 다시 연결해 주세요.", 404, true);
  try {
    const result = await runCall(session.client, call);
    const failed = call.kind === "tool" && isToolFailure(result);
    const view = presentResult(result);
    const outcome: CallResult = {
      kind: call.kind,
      title: call.kind === "resource" ? call.uri : call.name,
      ok: !failed,
      body: view.body,
      images: view.images,
    };
    const previous = session.view;
    writeSessionView(id, {
      remoteName: previous?.remoteName,
      remoteVersion: previous?.remoteVersion,
      instructions: previous?.instructions,
      catalog: previous?.catalog ?? { tools: [], resources: [], prompts: [] },
      result: outcome,
    });
    return { failed, body: view.body, images: view.images };
  } catch (error) {
    const disconnect = isTransportDown(error);
    if (disconnect) await closeSession(id);
    throw new InspectorError(describeMcpError(error), disconnect ? 409 : 502, disconnect);
  }
}

export async function describeConnection(id: string): Promise<SessionView | undefined> {
  const session = touchSession(id);
  if (!session) return undefined;
  if (session.view) return session.view;
  const catalog = await readCatalog(session.client);
  const remote = session.client.getServerVersion();
  const view: SessionView = {
    remoteName: remote?.name,
    remoteVersion: remote?.version,
    instructions: clip(session.client.getInstructions(), 2_000),
    catalog,
    result: null,
  };
  writeSessionView(id, view);
  return view;
}

export function dropConnection(id: string): Promise<void> {
  return closeSession(id);
}

function openTransport(input: ServerInput): {
  kind: SessionKind;
  transport: StdioClientTransport | StreamableHTTPClientTransport;
  stderrTail: () => string;
} {
  if (input.transport === "stdio") {
    const transport = new StdioClientTransport({
      command: input.command,
      args: input.args,
      cwd: input.cwd || undefined,
      env: { ...getDefaultEnvironment(), ...Object.fromEntries(input.env.map((pair) => [pair.key, pair.value])) },
      stderr: "pipe",
    });
    const chunks: Buffer[] = [];
    transport.stderr?.on("data", (chunk: Buffer | string) => {
      chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
    });
    return { kind: "stdio", transport, stderrTail: () => decodeStderr(chunks) };
  }

  const headers = Object.fromEntries(input.headers.map((pair) => [pair.key, pair.value]));
  const transport = new StreamableHTTPClientTransport(new URL(input.url), {
    requestInit: Object.keys(headers).length > 0 ? { headers } : undefined,
  });
  return { kind: "streamable-http", transport, stderrTail: () => "" };
}

async function readCatalog(client: Client): Promise<Catalog> {
  const capabilities = client.getServerCapabilities();
  const [tools, resources, prompts] = await Promise.all([
    capabilities?.tools ? client.listTools(undefined, { timeout: CALL_TIMEOUT_MS }) : Promise.resolve({ tools: [] }),
    capabilities?.resources
      ? client.listResources(undefined, { timeout: CALL_TIMEOUT_MS })
      : Promise.resolve({ resources: [] }),
    capabilities?.prompts
      ? client.listPrompts(undefined, { timeout: CALL_TIMEOUT_MS })
      : Promise.resolve({ prompts: [] }),
  ]);
  return {
    tools: tools.tools.map(mapTool),
    resources: resources.resources.map(mapResource),
    prompts: prompts.prompts.map(mapPrompt),
  };
}

async function runCall(client: Client, call: InspectorCall): Promise<unknown> {
  if (call.kind === "tool") {
    return client.callTool(
      { name: call.name, arguments: call.arguments },
      { timeout: CALL_TIMEOUT_MS },
    );
  }
  if (call.kind === "resource") {
    return client.readResource({ uri: call.uri }, { timeout: CALL_TIMEOUT_MS });
  }
  return client.getPrompt(
    { name: call.name, arguments: call.arguments },
    { timeout: CALL_TIMEOUT_MS },
  );
}

function mapTool(tool: { name: string; description?: string; inputSchema?: unknown }): ToolDef {
  return {
    name: tool.name,
    description: tool.description ?? "",
    inputSchema: tool.inputSchema ?? {},
  };
}

function mapResource(resource: { uri: string; name?: string; description?: string; mimeType?: string }): ResourceDef {
  return {
    uri: resource.uri,
    name: resource.name || resource.uri,
    description: resource.description ?? "",
    mimeType: resource.mimeType ?? "",
  };
}

function mapPrompt(prompt: {
  name: string;
  description?: string;
  arguments?: { name: string; description?: string; required?: boolean }[];
}): PromptDef {
  return {
    name: prompt.name,
    description: prompt.description ?? "",
    arguments: (prompt.arguments ?? []).map((arg) => ({
      name: arg.name,
      description: arg.description ?? "",
      required: arg.required === true,
    })),
  };
}

function isToolFailure(result: unknown): boolean {
  return typeof result === "object" && result !== null && "isError" in result && result.isError === true;
}

function decodeStderr(chunks: Buffer[]): string {
  if (chunks.length === 0) return "";
  const buffer = Buffer.concat(chunks);
  const tail = buffer.subarray(Math.max(0, buffer.length - 500));
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(tail);
  } catch {
    return new TextDecoder("euc-kr").decode(tail);
  }
}

function clip(value: string | undefined, limit: number): string | undefined {
  if (!value) return undefined;
  return value.length > limit ? `${value.slice(0, limit)}…` : value;
}

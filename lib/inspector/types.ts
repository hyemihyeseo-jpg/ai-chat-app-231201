import type { ResultImage } from "@/lib/inspector/result-view";

export type { ResultImage };

export type McpTransport = "stdio" | "streamable-http";

export type ConnectionStatus = "idle" | "connecting" | "connected" | "error";

export type KvPair = {
  key: string;
  value: string;
};

export type KvRow = KvPair & {
  id: string;
};

export type ServerInput = {
  name: string;
  transport: McpTransport;
  command: string;
  args: string[];
  cwd: string;
  env: KvPair[];
  url: string;
  headers: KvPair[];
};

export type McpServer = ServerInput & {
  id: string;
  status: ConnectionStatus;
  connectionId?: string;
  error?: string;
  instructions?: string;
  remoteName?: string;
  remoteVersion?: string;
  catalog?: Catalog;
};

export type ServerDraft = {
  id?: string;
  name: string;
  transport: McpTransport;
  command: string;
  argsText: string;
  cwd: string;
  envRows: KvRow[];
  url: string;
  headerRows: KvRow[];
};

export type ToolDef = {
  name: string;
  description: string;
  inputSchema: unknown;
};

export type ResourceDef = {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
};

export type PromptArg = {
  name: string;
  description: string;
  required: boolean;
};

export type PromptDef = {
  name: string;
  description: string;
  arguments: PromptArg[];
};

export type Catalog = {
  tools: ToolDef[];
  resources: ResourceDef[];
  prompts: PromptDef[];
};

export type InspectorTab = "tools" | "resources" | "prompts";

export type CallKind = "tool" | "resource" | "prompt";

export type CallResult = {
  kind: CallKind;
  title: string;
  ok: boolean;
  body: string;
  images?: ResultImage[];
};

import type { Catalog, InspectorTab, KvPair, McpServer, McpTransport, PromptDef, ResourceDef, ToolDef } from "@/lib/inspector/types";
import { readJson, writeJson } from "@/lib/storage/remote";

export const INSPECTOR_STORAGE_KEY = "ai-chat-app:inspector-servers";

const MAX_SERVERS = 40;
const MAX_ID = 80;
const MAX_NAME = 64;
const MAX_TEXT = 300;
const MAX_URL = 2_000;
const MAX_ARG = 500;
const MAX_ARGS = 40;
const MAX_PAIRS = 30;
const MAX_PAIR = 4_000;

export type Workspace = {
  tab: InspectorTab;
  toolName: string | null;
  toolArgsText: string;
  resourceUri: string;
  promptName: string | null;
  promptValues: Record<string, string>;
};

export type InspectorState = {
  servers: McpServer[];
  selectedId: string | null;
  workspace: Workspace;
};

export type InspectorLive = InspectorState & {
  ready: boolean;
};

const EMPTY_WORKSPACE: Workspace = {
  tab: "tools",
  toolName: null,
  toolArgsText: "{}",
  resourceUri: "",
  promptName: null,
  promptValues: {},
};

const EMPTY_LIVE: InspectorLive = { servers: [], selectedId: null, ready: false, workspace: EMPTY_WORKSPACE };

const STATE_URL = "/api/inspector/state";

let live: InspectorLive | null = null;
let hydrateStarted = false;
let allowPersist = false;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let lastPersistOk: boolean | null = null;
const listeners = new Set<() => void>();
const persistListeners = new Set<(ok: boolean) => void>();

type StoredServer = {
  id: string;
  name: string;
  transport: McpTransport;
  command: string;
  args: string[];
  cwd: string;
  env: KvPair[];
  url: string;
  headers: KvPair[];
  connectionId?: string;
  catalog?: Catalog;
  remoteName?: string;
  remoteVersion?: string;
  instructions?: string;
};

export function parseInspectorState(value: unknown): InspectorState | null {
  if (!isRecord(value) || !Array.isArray(value.servers)) return null;
  return parseState(value);
}

export function serializeInspectorState(state: InspectorState): {
  selectedId: string | null;
  servers: StoredServer[];
  workspace: Workspace;
} {
  const stored = state.servers.slice(0, MAX_SERVERS).map(toStored);
  const selected = stored.some((server) => server.id === state.selectedId) ? state.selectedId : null;
  return { selectedId: selected, servers: stored, workspace: state.workspace };
}

export function subscribeInspector(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function subscribePersist(listener: (ok: boolean) => void): () => void {
  persistListeners.add(listener);
  if (lastPersistOk !== null) listener(lastPersistOk);
  return () => persistListeners.delete(listener);
}

export function getInspectorSnapshot(): InspectorLive {
  bindPageHide();
  if (!live) {
    live = { ...emptyState(), ready: false };
    if (!hydrateStarted) {
      hydrateStarted = true;
      void hydrate();
    }
  }
  return live;
}

export function getInspectorServerSnapshot(): InspectorLive {
  return EMPTY_LIVE;
}

export function writeInspectorLive(next: Pick<InspectorState, "servers" | "selectedId">): void {
  const current = getInspectorSnapshot();
  publish({ ...current, servers: next.servers, selectedId: next.selectedId, ready: true });
}

export function patchWorkspace(patch: Partial<Workspace>): void {
  const current = getInspectorSnapshot();
  publish({ ...current, workspace: { ...current.workspace, ...patch }, ready: true });
}

export async function flushInspector(): Promise<void> {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = null;
  }
  if (!allowPersist || !live?.ready) return;
  const ok = await writeJson(STATE_URL, serializeInspectorState(live));
  reportPersist(ok);
}

function publish(next: InspectorLive): void {
  live = next;
  for (const listener of listeners) listener();
  schedulePersist();
}

function schedulePersist(): void {
  if (!allowPersist || !live?.ready) return;
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    persistTimer = null;
    void flushInspector();
  }, 300);
}

async function hydrate(): Promise<void> {
  const loaded = await loadStoredInspector();
  if (live?.ready) return;
  live = { ...loaded.state, ready: true };
  allowPersist = loaded.ok;
  for (const listener of listeners) listener();
  if (!loaded.ok) reportPersist(false);
}

async function loadStoredInspector(): Promise<{ state: InspectorState; ok: boolean }> {
  const remote = await readJson(STATE_URL);
  if (!remote.ok) return { state: readLocalInspector(), ok: false };

  const record = isRecord(remote.value) ? remote.value.state : null;
  const remoteState = record == null ? null : parseInspectorState(record);
  if (remoteState) {
    clearLocalInspector();
    return { state: remoteState, ok: true };
  }

  const local = readLocalInspectorRecord();
  if (local) {
    const saved = await writeJson(STATE_URL, local);
    if (saved) clearLocalInspector();
    return { state: parseInspectorState(local) ?? emptyState(), ok: saved };
  }

  return { state: emptyState(), ok: true };
}

function readLocalInspector(): InspectorState {
  const record = readLocalInspectorRecord();
  return record ? (parseInspectorState(record) ?? emptyState()) : emptyState();
}

function readLocalInspectorRecord(): unknown | null {
  try {
    const raw = localStorage.getItem(INSPECTOR_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function clearLocalInspector(): void {
  try {
    localStorage.removeItem(INSPECTOR_STORAGE_KEY);
  } catch {
    // The browser copy is only a migration source.
  }
}

function reportPersist(ok: boolean): void {
  lastPersistOk = ok;
  for (const listener of persistListeners) listener(ok);
}

let pageHideBound = false;

function bindPageHide(): void {
  if (pageHideBound || typeof window === "undefined") return;
  pageHideBound = true;
  window.addEventListener("pagehide", () => {
    void flushInspector();
  });
}

function emptyState(): InspectorState {
  return { servers: [], selectedId: null, workspace: EMPTY_WORKSPACE };
}

function toStored(server: McpServer): StoredServer {
  const stored: StoredServer = {
    id: server.id,
    name: server.name,
    transport: server.transport,
    command: server.command,
    args: server.args,
    cwd: server.cwd,
    env: server.env,
    url: server.url,
    headers: server.headers,
  };
  if (server.status === "connected" && isConnectionId(server.connectionId)) {
    stored.connectionId = server.connectionId;
    if (server.catalog) stored.catalog = server.catalog;
    if (server.remoteName) stored.remoteName = server.remoteName;
    if (server.remoteVersion) stored.remoteVersion = server.remoteVersion;
    if (server.instructions) stored.instructions = server.instructions;
  }
  return stored;
}

function parseState(value: unknown): InspectorState {
  if (!isRecord(value) || !Array.isArray(value.servers)) return emptyState();
  const servers: McpServer[] = [];
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const item of value.servers) {
    if (servers.length >= MAX_SERVERS) break;
    const server = parseServer(item);
    if (!server || ids.has(server.id) || names.has(server.name)) continue;
    ids.add(server.id);
    names.add(server.name);
    servers.push(server);
  }
  const selectedId = typeof value.selectedId === "string" && ids.has(value.selectedId) ? value.selectedId : null;
  return { servers, selectedId, workspace: readWorkspace(value.workspace) };
}

function parseServer(value: unknown): McpServer | null {
  if (!isRecord(value)) return null;
  if (!isBounded(value.id, MAX_ID) || !isBounded(value.name, MAX_NAME)) return null;
  if (value.transport !== "stdio" && value.transport !== "streamable-http") return null;
  const command = readText(value.command, MAX_TEXT);
  const cwd = readText(value.cwd, MAX_TEXT);
  const url = readText(value.url, MAX_URL);
  const args = readArgs(value.args);
  const env = readPairs(value.env);
  const headers = readPairs(value.headers);
  if (command === null || cwd === null || url === null || !args || !env || !headers) return null;
  return {
    id: value.id,
    name: value.name,
    transport: value.transport,
    command,
    args,
    cwd,
    env,
    url,
    headers,
    status: isConnectionId(value.connectionId) ? "connected" : "idle",
    connectionId: isConnectionId(value.connectionId) ? value.connectionId : undefined,
    catalog: readCatalog(value.catalog),
    remoteName: readOptional(value.remoteName, MAX_NAME),
    remoteVersion: readOptional(value.remoteVersion, MAX_TEXT),
    instructions: readOptional(value.instructions, 2_000),
  };
}

function readText(value: unknown, max: number): string | null {
  if (typeof value !== "string" || value.length > max) return null;
  return value;
}

function readArgs(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_ARGS) return null;
  if (value.some((item) => typeof item !== "string" || item.length > MAX_ARG)) return null;
  return value;
}

function readPairs(value: unknown): KvPair[] | null {
  if (!Array.isArray(value) || value.length > MAX_PAIRS) return null;
  const pairs: KvPair[] = [];
  for (const item of value) {
    if (!isRecord(item) || !isBounded(item.key, MAX_PAIR) || typeof item.value !== "string" || item.value.length > MAX_PAIR) {
      return null;
    }
    pairs.push({ key: item.key, value: item.value });
  }
  return pairs;
}

function readWorkspace(value: unknown): Workspace {
  if (!isRecord(value)) return EMPTY_WORKSPACE;
  const tab = value.tab === "resources" || value.tab === "prompts" ? value.tab : "tools";
  const toolArgsText = typeof value.toolArgsText === "string" && value.toolArgsText.length <= 100_000 ? value.toolArgsText : "{}";
  const promptValues: Record<string, string> = {};
  if (isRecord(value.promptValues)) {
    for (const [key, item] of Object.entries(value.promptValues)) {
      if (Object.keys(promptValues).length >= 40) break;
      if (typeof item === "string" && key.length <= MAX_PAIR && item.length <= MAX_PAIR) promptValues[key] = item;
    }
  }
  return {
    tab,
    toolName: readOptional(value.toolName, MAX_NAME) || null,
    toolArgsText,
    resourceUri: readOptional(value.resourceUri, MAX_URL) ?? "",
    promptName: readOptional(value.promptName, MAX_NAME) || null,
    promptValues,
  };
}

function readCatalog(value: unknown): Catalog | undefined {
  if (!isRecord(value) || !Array.isArray(value.tools) || !Array.isArray(value.resources) || !Array.isArray(value.prompts)) {
    return undefined;
  }
  return {
    tools: value.tools.filter(isTool).slice(0, 200),
    resources: value.resources.filter(isResource).slice(0, 200),
    prompts: value.prompts.filter(isPrompt).slice(0, 200),
  };
}

function isTool(value: unknown): value is ToolDef {
  return isRecord(value) && typeof value.name === "string" && (value.description === undefined || typeof value.description === "string");
}

function isResource(value: unknown): value is ResourceDef {
  return isRecord(value) && typeof value.uri === "string" && typeof value.name === "string";
}

function isPrompt(value: unknown): value is PromptDef {
  return isRecord(value) && typeof value.name === "string" && Array.isArray(value.arguments);
}

function readOptional(value: unknown, max: number): string | undefined {
  if (typeof value !== "string" || value.length === 0 || value.length > max) return undefined;
  return value;
}

function isConnectionId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

function isBounded(value: unknown, max: number): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= max;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
